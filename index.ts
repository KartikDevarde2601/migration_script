import axios from "axios";
import * as fs from "fs";
import * as path from "path";
import FormData from "form-data";
import data from "./dataset_three/gt_109.json";

interface Dish {
  name: string;
  weight: number;
  dish_id: number;
}

interface Payload {
  image: string;
  dishes: Dish[];
}

const API_BASE_URL = "https://pl-api.iiit.ac.in/cdith/nutritionscanner";
const PROGRAM_ID = "6";
const USER_ID = "10";
const IMAGES_DIR = "./dataset_three";
const AUTH_TOKEN = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOjEwLCJlbWFpbCI6InRlc3RAZ21haWwuY29tIiwiaWF0IjoxNzcxMjI0MTA3LCJleHAiOjE3NzEyMjU5MDd9.p7_ggf-KUInIhhiW5c-l2cq2HeXGQ3Bf-qJHUBSg8hQ"; // Replace with your actual Bearer token

// Rate limiting config
const MAX_RETRIES = 3;
const INITIAL_RETRY_DELAY_MS = 2000; // 2 seconds, doubles each retry
const DELAY_BETWEEN_REQUESTS_MS = 1500; // 1.5 seconds between each upload
const RETRY_ROUNDS = 3; // number of times to retry all failed items
const RETRY_ROUND_DELAYS = [10000, 30000, 60000]; // wait before each retry round (10s, 30s, 60s)

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function insertMeal(payload: Payload) {
  const form = new FormData();

  form.append("program_id", PROGRAM_ID);
  form.append("user_id", USER_ID);

  // Append image file if it exists
  const imagePath = path.join(IMAGES_DIR, `${payload.image}.jpg`);
  if (fs.existsSync(imagePath)) {
    form.append("image", fs.createReadStream(imagePath), {
      contentType: "image/jpeg",
    });
  } else {
    console.warn(`Image not found: ${imagePath}`);
    form.append("image_url", payload.image); // fallback to image_url
  }

  // Format dishes for userIdentifiedDishes
  const userIdentifiedDishes = payload.dishes.map((dish) => ({
    dishId: dish.dish_id,
    dishName: dish.name,
    weight: dish.weight,
    position: "center",
  }));

  form.append("aiIdentifiedDishes", "");
  userIdentifiedDishes.forEach((dish) => {
    form.append("userIdentifiedDishes", JSON.stringify(dish));
  });
  form.append("feedback", "");

  let lastError: unknown;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      const response = await axios.post(`${API_BASE_URL}/meals/save`, form, {
        headers: {
          ...form.getHeaders(),
          accept: "application/json",
          Authorization: `Bearer ${AUTH_TOKEN}`,
        },
        timeout: 60000,
      });
      console.log(`✅ Inserted: ${payload.image}`, response.status);
      return response.data;
    } catch (error) {
      lastError = error;
      const isRateLimited =
        axios.isAxiosError(error) &&
        (error.response?.status === 429 ||
          error.response?.status === 503 ||
          (error.response?.data && String(error.response.data).includes("SlowDown")));

      if (isRateLimited && attempt < MAX_RETRIES) {
        const delay = INITIAL_RETRY_DELAY_MS * Math.pow(2, attempt);
        console.warn(
          `⏳ Rate limited on ${payload.image}, retrying in ${delay / 1000}s (attempt ${attempt + 1}/${MAX_RETRIES})...`
        );
        await sleep(delay);
        continue;
      }

      if (axios.isAxiosError(error)) {
        console.error(`❌ Failed: ${payload.image}`, error.response?.status, error.response?.data);
      } else {
        console.error(`❌ Error: ${payload.image}`, error);
      }
      throw error;
    }
  }
  throw lastError;
}

async function processBatch(payloads: Payload[], label: string): Promise<{ succeeded: number; failed: Payload[] }> {
  let succeeded = 0;
  const failed: Payload[] = [];

  for (let i = 0; i < payloads.length; i++) {
    const payload = payloads[i];
    console.log(`\n[${label}] Processing ${i + 1}/${payloads.length}: ${payload.image}`);
    try {
      await insertMeal(payload);
      succeeded++;
    } catch (error) {
      failed.push(payload);
      console.log("Continuing to next item...");
    }

    // Delay between requests to avoid S3 rate limiting
    if (i < payloads.length - 1) {
      await sleep(DELAY_BETWEEN_REQUESTS_MS);
    }
  }

  return { succeeded, failed };
}

async function insertAllData(payloads: Payload[]) {
  console.log(`Starting migration of ${payloads.length} meals...`);

  // Initial pass
  let { succeeded: totalSuccess, failed } = await processBatch(payloads, "Pass 1");

  // Retry rounds for failed items
  for (let round = 0; round < RETRY_ROUNDS && failed.length > 0; round++) {
    const waitTime = RETRY_ROUND_DELAYS[round] || 60000;
    console.log(
      `\n🔄 Retry round ${round + 1}/${RETRY_ROUNDS}: ${failed.length} failed items. Waiting ${waitTime / 1000}s before retrying...`
    );
    await sleep(waitTime);

    const result = await processBatch(failed, `Retry ${round + 1}`);
    totalSuccess += result.succeeded;
    failed = result.failed;
  }

  if (failed.length > 0) {
    console.log(`\n⚠️  Still failed after all retries (${failed.length} items):`);
    failed.forEach((p) => console.log(`   - ${p.image}`));
  }

  console.log(
    `\n🏁 Migration complete! ✅ ${totalSuccess} succeeded, ❌ ${failed.length} permanently failed out of ${payloads.length} total.`
  );
}

insertAllData(data as Payload[]);
