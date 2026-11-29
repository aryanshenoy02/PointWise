# PointFlow - AI Website Navigator

Navigate any website with natural language. Like GPS for the internet.

PointFlow is a Chrome Extension (Manifest V3) that helps users find and interact with elements on any web page through a side panel interface, visual element highlighting, and guided pointer overlays.

## Installation (Developer Mode)

1. Open Google Chrome and navigate to `chrome://extensions/`.
2. Enable **Developer mode** using the toggle in the top-right corner.
3. Click **Load unpacked**.
4. Select the `PointFlow` project directory containing `manifest.json`.
5. Click the **PointFlow** icon in the Chrome toolbar to open the side panel.

## Project Structure

```text
PointFlow/
├── manifest.json                 # Chrome Extension Manifest V3 configuration
├── README.md                     # Project documentation
├── background/
│   └── background.js             # Background service worker (ES module)
├── sidepanel/
│   └── sidepanel.html            # Side panel UI entry point
├── content/
│   ├── dom-extractor.js          # Extracts page DOM structure and interactive elements
│   ├── ad-detector.js            # Identifies and filters advertisement elements
│   ├── element-highlighter.js    # Highlights target elements on the page
│   ├── pointer-overlay.js        # Renders guided pointer overlays
│   ├── navigation-detector.js    # Tracks page and DOM navigation changes
│   ├── content-main.js           # Content script coordinator
│   └── content-styles.css        # Styles for highlights and pointer overlays
└── icons/
    ├── icon16.png
    ├── icon32.png
    ├── icon48.png
    └── icon128.png
```
