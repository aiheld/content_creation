# Application Workflow & User Journey

This document outlines the logical flow of the **ContentGenius AI** application, detailing how data moves from user input to AI processing and final export.

---

## 1. Single Product Workflow

The **Single Product Mode** is designed for deep, iterative work on a specific item.

### Step 1: Input & Configuration
1.  **Image Upload (Optional)**: User drags & drops an image.
    *   *System*: Converts image to Base64 string (`data:image/...`).
2.  **Text Inputs**: User fills fields: Name, Brand, Category, Features.
3.  **Settings**: User selects Target Channel (e.g., Amazon), Tone (e.g., Witty), and Language.

### Step 2: Generation Trigger
1.  User clicks **"Generate Content"**.
2.  *System Validation*: Checks if "Product Name" is present.
3.  *UI State*: Enters `loading` state (Skeleton loader displayed).

### Step 3: AI Processing (Gemini API)
1.  **Prompt Construction**: A structured prompt is built injecting all user variables.
2.  **Multimodal Request**: If an image exists, it is attached as inline data along with the text prompt.
3.  **API Call**: Request sent to `gemini-2.5-flash` model.
4.  **JSON Enforcement**: Response schema is enforced to ensure valid JSON output.

### Step 4: Output Rendering
1.  **Parsing**: The raw JSON text from Gemini is parsed into a `GeneratedContent` object.
2.  **Display**: The `ProductContentPreview` component renders the data into tabs:
    *   **Overview**: Strategy notes.
    *   **Title**: Optimized product title.
    *   **Bullets**: Feature list.
    *   **Long Description**: HTML-rendered text.
    *   **SEO**: Metadata preview.
    *   **Social**: Mock social media post card.

### Step 5: Export
*   **Copy**: User copies individual sections or the full content.
*   **File Download**: User selects PDF/DOCX/JSON in the `ExportModal`.

---

## 2. Bulk Upload Workflow

The **Bulk Mode** is designed for high-volume processing using a queue system.

### Step 1: Data Ingestion
1.  **File Selection**: User uploads a `.csv` or `.json` file.
    *   *System*: Parses the file content.
    *   *CSV Parser*: Maps columns (Product Name, Brand, Category, Features) to the input object.
    *   *JSON Parser*: Validates array structure.
2.  **Queue Creation**: Each row/object creates a `BulkItem` with status `idle`.

### Step 2: Queue Processing
1.  User clicks **"Generate All"**.
2.  **Loop Execution**: The system iterates through the `items` array.
    *   *Skip Condition*: If status is already `success`, skip.
    *   *State Update*: Set current item status to `pending` (Spinner UI).
3.  **Sequential API Calls**: `generateProductContent` is called for the current item.
    *   *Note*: Processing is currently sequential to respect rate limits, but can be parallelized.
4.  **Result Handling**:
    *   *Success*: Status -> `success`, result stored in `item.result`.
    *   *Error*: Status -> `error`, error message stored. Queue continues to next item.

### Step 3: Review & Export
1.  **Grid View**: Cards show status badges (Generated, Failed, Pending).
2.  **Detail View**: Clicking **"View"** opens the `ProductContentPreview` modal for that specific item.
3.  **Batch Export**: Clicking **"Download All"** aggregates all successful results into a single JSON file.

---

## 3. Data Models

### Input Object (`ProductInput`)
```typescript
{
  productName: string;
  brand: string;
  category: string;
  features: string;
  channel: string; // e.g., 'Amazon'
  tone: string;    // e.g., 'Luxury'
  language: string;
  imageBase64?: string; // Optional
}
```

### Output Object (`GeneratedContent`)
```typescript
{
  overview: string;
  title: string;
  bullets: string[];
  longDescription: string; // HTML string
  seoTitle: string;
  seoMetaDescription: string;
  seoKeywords: string;
  socialCopy: string;
}
```
