import * as fs from "fs";
import * as path from "path";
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

const IMAGES_DIR = "./dataset_three";

function verifyImages(payloads: Payload[]) {
  const totalImages = payloads.length;
  const missing: string[] = [];
  const found: string[] = [];

  console.log("🔍 Verifying images in Data-migration folder...\n");

  for (const payload of payloads) {
    const imagePath = path.join(IMAGES_DIR, `${payload.image}.jpg`);
    if (fs.existsSync(imagePath)) {
      found.push(payload.image);
    } else {
      missing.push(payload.image);
    }
  }

  // Summary
  console.log("=".repeat(60));
  console.log("📊 IMAGE VERIFICATION SUMMARY");
  console.log("=".repeat(60));
  console.log(`Total entries in JSON : ${totalImages}`);
  console.log(`✅ Images found       : ${found.length}`);
  console.log(`❌ Images missing     : ${missing.length}`);
  console.log("=".repeat(60));

  if (missing.length > 0) {
    console.log("\n❌ MISSING IMAGES:");
    missing.forEach((img, i) => {
      console.log(`  ${i + 1}. ${img}.jpg`);
    });
  } else {
    console.log("\n🎉 All images are present! Migration is ready to go.");
  }

  // Also check for extra images in the folder that are NOT in the JSON
  const allFiles = fs.readdirSync(IMAGES_DIR).filter((f) => f.endsWith(".jpg"));
  const jsonImageFiles = new Set(payloads.map((p) => `${p.image}.jpg`));
  const extraFiles = allFiles.filter((f) => !jsonImageFiles.has(f));

  if (extraFiles.length > 0) {
    console.log(
      `\n⚠️  EXTRA IMAGES (in folder but not in JSON): ${extraFiles.length}`,
    );
    extraFiles.forEach((img, i) => {
      console.log(`  ${i + 1}. ${img}`);
    });
  }

  console.log("\n" + "=".repeat(60));

  // Exit with error code if missing
  if (missing.length > 0) {
    process.exit(1);
  }
}

verifyImages(data as Payload[]);
