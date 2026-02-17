import axios from "axios";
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

interface DbDish {
  dish_id: number;
  dish_name: string;
}

const API_BASE_URL = "https://pl-api.iiit.ac.in/cdith/nutritionscanner";
const AUTH_TOKEN =
  "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOjEwLCJlbWFpbCI6InRlc3RAZ21haWwuY29tIiwiaWF0IjoxNzcxMTc2MTc3LCJleHAiOjE3NzExNzc5Nzd9._29YtHG8mBJB9J1VZMqTEhtC-M1RB1mWO70bf1Loizs";

async function fetchAllDishesFromDb(): Promise<DbDish[]> {
  const allDishes: DbDish[] = [];
  let page = 1;
  const limit = 100;

  while (true) {
    const response = await axios.get(`${API_BASE_URL}/dishes`, {
      params: { page, limit, sortBy: "created_at", sortOrder: "asc" },
      headers: { accept: "application/json", Authorization: AUTH_TOKEN },
    });

    const dishes: DbDish[] = response.data.data;
    if (!dishes || dishes.length === 0) break;
    allDishes.push(...dishes);
    if (dishes.length < limit) break;
    page++;
  }

  return allDishes;
}

async function verifyDishes() {
  console.log("📡 Fetching dishes from database...\n");
  const dbDishes = await fetchAllDishesFromDb();

  // Build DB lookup (lowercase name -> dish)
  const dbMap = new Map<string, DbDish>();
  for (const d of dbDishes) {
    dbMap.set(d.dish_name.toLowerCase().trim(), d);
  }

  // Collect unique dish names from JSON
  const jsonDishNames = new Set<string>();
  for (const payload of data as Payload[]) {
    for (const dish of payload.dishes) {
      jsonDishNames.add(dish.name.toLowerCase().trim());
    }
  }

  // Collect unique DB dish names
  const dbDishNames = new Set<string>(
    dbDishes.map((d) => d.dish_name.toLowerCase().trim()),
  );

  // Compare
  const matched: { name: string; jsonName: string; dbId: number }[] = [];
  const missingInDb: string[] = [];

  for (const name of jsonDishNames) {
    const dbDish = dbMap.get(name);
    if (dbDish) {
      matched.push({ name, jsonName: name, dbId: dbDish.dish_id });
    } else {
      missingInDb.push(name);
    }
  }

  const extraInDb = [...dbDishNames].filter((name) => !jsonDishNames.has(name));

  // Report
  console.log("=".repeat(60));
  console.log("📊 DISH NAME VERIFICATION REPORT");
  console.log("=".repeat(60));
  console.log(`Unique dish names in JSON : ${jsonDishNames.size}`);
  console.log(`Total dishes in Database  : ${dbDishes.length}`);
  console.log(`✅ Matched                : ${matched.length}`);
  console.log(`❌ In JSON but NOT in DB  : ${missingInDb.length}`);
  console.log(`⚠️  In DB but NOT in JSON  : ${extraInDb.length}`);
  console.log("=".repeat(60));

  if (matched.length > 0) {
    console.log("\n✅ MATCHED DISHES:");
    matched.forEach((m, i) => {
      console.log(`  ${i + 1}. "${m.name}" -> DB dish_id: ${m.dbId}`);
    });
  }

  if (missingInDb.length > 0) {
    console.log("\n❌ IN JSON BUT MISSING FROM DATABASE:");
    missingInDb.forEach((name, i) => {
      console.log(`  ${i + 1}. "${name}"`);
    });
  }

  if (extraInDb.length > 0) {
    console.log("\n⚠️  IN DATABASE BUT NOT USED IN JSON:");
    extraInDb.forEach((name, i) => {
      console.log(`  ${i + 1}. "${name}"`);
    });
  }

  console.log("\n" + "=".repeat(60));

  if (missingInDb.length === 0) {
    console.log("🎉 All JSON dish names exist in the database!");
  } else {
    console.log(
      `⛔ ${missingInDb.length} dish(es) from JSON are missing in the database.`,
    );
    process.exit(1);
  }
}

verifyDishes().catch((err) => {
  console.error("Fatal error:", err.message);
  process.exit(1);
});
