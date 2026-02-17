# Data Migration Scripts for Nutrition Scanner

This repository contains three TypeScript scripts for migrating meal data to the Nutrition Scanner API. The scripts handle data validation, image verification, and batch uploading with rate limiting and retry logic.

## 📋 Overview

The project consists of three main scripts:

1. **`verify-dishes.ts`** - Validates that all dishes in the JSON data exist in the database
2. **`verify-images.ts`** - Verifies that all required image files are present locally
3. **`index.ts`** - Performs the actual data migration with robust error handling

## 🚀 Prerequisites

- Node.js (v14 or higher)
- pnpm package manager
- Valid authentication token for the Nutrition Scanner API
- Dataset with JSON file (`gt_109.json`) and corresponding image files

## 📦 Installation

```bash
# Install dependencies
pnpm install
```

## 📂 Project Structure

```
data-migration-aig/
├── dataset_one/          # Dataset folder (images + JSON)
├── dataset_two/          # Dataset folder (images + JSON)
├── dataset_three/        # Dataset folder (images + JSON)
│   └── gt_109.json      # Ground truth JSON data
├── index.ts             # Main migration script
├── verify-dishes.ts     # Dish validation script
├── verify-images.ts     # Image verification script
├── package.json
└── README.md
```

## 📄 JSON Data Format

The JSON file should contain an array of meal payloads:

```json
[
  {
    "image": "image_001",
    "dishes": [
      {
        "name": "Rice",
        "weight": 150,
        "dish_id": 1
      },
      {
        "name": "Dal",
        "weight": 100,
        "dish_id": 2
      }
    ]
  }
]
```

## 🔧 Configuration

### Switching Between Datasets

All three scripts import data from the same dataset folder. To switch between datasets, update the import statement in **ALL THREE files**:

**Current configuration (dataset_three):**

```typescript
// In index.ts
import data from "./dataset_three/gt_109.json";
const IMAGES_DIR = "./dataset_three";

// In verify-dishes.ts
import data from "./dataset_three/gt_109.json";

// In verify-images.ts
import data from "./dataset_three/gt_109.json";
const IMAGES_DIR = "./dataset_three";
```

**To use dataset_one:**
```typescript
import data from "./dataset_one/gt_109.json";
const IMAGES_DIR = "./dataset_one"; // Also update in index.ts and verify-images.ts
```

**To use dataset_two:**
```typescript
import data from "./dataset_two/gt_109.json";
const IMAGES_DIR = "./dataset_two"; // Also update in index.ts and verify-images.ts
```

⚠️ **Important**: Make sure to update the import path in all three scripts consistently to avoid mismatches between validation and migration.

### Other Configuration Parameters

Before running the scripts, also update these constants:

#### In `index.ts`:
- `API_BASE_URL` - API endpoint (default: `https://pl-api.iiit.ac.in/cdith/nutritionscanner`)
- `PROGRAM_ID` - Program identifier (default: `"6"`)
- `USER_ID` - User identifier (default: `"10"`)
- `AUTH_TOKEN` - Your Bearer authentication token (expires periodically)

#### In `verify-dishes.ts`:
- `API_BASE_URL` - API endpoint
- `AUTH_TOKEN` - Your Bearer authentication token

## 🎯 Usage

### Step 1: Verify Dishes

Validates that all dish names in your JSON exist in the database:

```bash
pnpm ts-node verify-dishes.ts
```

**Output:**
- ✅ Number of matched dishes
- ❌ Dishes in JSON but missing from database
- ⚠️ Dishes in database but not used in JSON

**Exit codes:**
- `0` - All dishes validated successfully
- `1` - Missing dishes found (migration will fail)

### Step 2: Verify Images

Checks that all required image files are present locally:

```bash
pnpm ts-node verify-images.ts
```

**Output:**
- ✅ Number of images found
- ❌ Missing image files
- ⚠️ Extra images not referenced in JSON

**Exit codes:**
- `0` - All images present
- `1` - Missing images found

### Step 3: Run Migration

Uploads meal data with images to the API:

```bash
pnpm run run
# or
pnpm ts-node index.ts
```

## ⚙️ Migration Features

### Rate Limiting & Retry Logic

The migration script includes robust error handling:

- **Request Delay**: 1.5 seconds between each upload to avoid rate limiting
- **Auto Retry**: Up to 3 retries per failed request with exponential backoff (2s, 4s, 8s)
- **Batch Retries**: 3 rounds of retrying all failed items with delays (10s, 30s, 60s)
- **Timeout**: 60-second timeout per request

### Progress Tracking

```
[Pass 1] Processing 1/100: image_001
✅ Inserted: image_001 200

[Pass 1] Processing 2/100: image_002
⏳ Rate limited on image_002, retrying in 2s (attempt 1/3)...
✅ Inserted: image_002 200

...

🔄 Retry round 1/3: 5 failed items. Waiting 10s before retrying...
[Retry 1] Processing 1/5: image_045
✅ Inserted: image_045 200

🏁 Migration complete! ✅ 95 succeeded, ❌ 5 permanently failed out of 100 total.
```

## 🔍 Script Details

### 1. verify-dishes.ts

**Purpose**: Ensures data integrity by validating dish names against the database.

**Process**:
1. Fetches all dishes from the API (paginated, 100 per page)
2. Extracts unique dish names from JSON
3. Performs case-insensitive matching
4. Reports matched, missing, and extra dishes

**Use case**: Run before migration to prevent API errors from invalid dish references.

---

### 2. verify-images.ts

**Purpose**: Confirms all required images are available locally before upload.

**Process**:
1. Reads the JSON payload
2. Checks if each referenced image file exists (`.jpg` format)
3. Reports found/missing images
4. Identifies extra images in folder not referenced in JSON

**Use case**: Run before migration to avoid upload failures due to missing images.

---

### 3. index.ts

**Purpose**: Main migration script that uploads meals with images to the API.

**Process**:
1. Reads JSON payload and image files
2. Creates multipart form data for each meal
3. Uploads with `program_id`, `user_id`, image, and dishes
4. Handles rate limiting with exponential backoff
5. Retries failed uploads multiple times
6. Provides detailed progress and error reporting

**Key Features**:
- **FormData Upload**: Uses `form-data` to send images and metadata
- **Fallback Handling**: Uses image URL if local file not found
- **Structured Dishes**: Formats dishes as `userIdentifiedDishes` with position
- **Comprehensive Logging**: Success/failure status for each upload

**Dataset Configuration**:
- Update the import path `import data from "./dataset_three/gt_109.json"` to switch datasets
- Also update `IMAGES_DIR = "./dataset_three"` to match the dataset folder

## 🛠️ API Endpoints Used

- `GET /dishes` - Fetch dish catalog (paginated)
- `POST /meals/save` - Upload meal with image and dishes

## ⚠️ Important Notes

1. **Authentication**: Bearer tokens expire - update `AUTH_TOKEN` if you get 401 errors
2. **Image Format**: Images must be `.jpg` format
3. **Rate Limits**: S3 and API rate limits are handled automatically
4. **Timeouts**: Long uploads may timeout - script will retry automatically
5. **Dataset Selection**: Update import paths when switching between datasets

## 🐛 Troubleshooting

### "Failed: image_xxx 401"
- Your auth token has expired. Generate a new one and update the scripts.

### "Image not found: ./dataset_three/xxx.jpg"
- Run `verify-images.ts` to identify missing files
- Ensure images are named correctly (matching JSON `image` field + `.jpg`)

### "In JSON but NOT in DB"
- Run `verify-dishes.ts` to see which dishes are missing
- Add missing dishes to database or update JSON with correct dish names/IDs

### Rate limiting errors (429/503)
- The script automatically handles this with retries
- If persistent, increase `DELAY_BETWEEN_REQUESTS_MS` in `index.ts`

### "Cannot find module './dataset_xxx/gt_109.json'"
- You're trying to run a script with the wrong dataset path
- Update the import statement at the top of the file to match your desired dataset
- Ensure the JSON file exists in that dataset folder

## 📊 Success Metrics

After running the migration, you'll see:
- Total meals processed
- Successfully uploaded meals
- Failed uploads (with image names)
- Final success rate

## 🔐 Security

- **Never commit auth tokens** to version control
- Consider using environment variables for sensitive data
- Tokens are visible in the code - rotate them regularly

## 📝 License

ISC

## 👤 Author

Kartik Devarde

---

**Need help?** Check the console output for detailed error messages and stack traces.