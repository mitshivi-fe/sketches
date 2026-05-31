# Product Specification: Multi-Session Local Excalidraw App

## 1. Overview

The goal of this project is to build a modern Next.js/React application that leverages the open-source Excalidraw library. While the official hosted free version of Excalidraw acts as a single global workspace, this application will allow users to create, manage, and switch between **multiple distinct Excalidraw sessions**. All session data (drawings, states, and files) will be persisted locally in the user's browser using `localStorage`.

---

## 2. Core Dependencies & Resources

To implement the whiteboard functionality natively within a React ecosystem, the project will utilize Excalidraw's official component library.

* **Official GitHub Repository:** [excalidraw/excalidraw](https://github.com/excalidraw/excalidraw)
* **NPM Package:** `@excalidraw/excalidraw`
* **Documentation:** [Excalidraw Developer Docs](https://docs.excalidraw.com/)

---

## 3. Technical Stack

* **Framework:** Next.js (App Router recommended for modern standards)
* **UI Library:** React (Functional components, Hooks)
* **State Management:** React Context API or Zustand (for managing the active session and lists of saved sessions)
* **Storage:** Browser `localStorage` (via custom React hooks like `useLocalStorage`)
* **Styling:** Tailwind CSS (for the dashboard, sidebar, and layout wrapping the Excalidraw component)

---

## 4. Feature Requirements

| Feature | Description |
| --- | --- |
| **Dashboard / Sidebar** | A UI component listing all saved Excalidraw sessions. Allows users to create a new session, rename existing ones, or delete them. |
| **Multi-Session Support** | The app must dynamically mount the `<Excalidraw />` component and feed it the specific `initialData` (elements and app state) tied to the currently selected session ID. |
| **Auto-Save Mechanism** | Listen to Excalidraw's `onChange` event (debounced to prevent performance bottlenecks) to serialize and save the current canvas state into `localStorage` under the active session's ID. |
| **Local Persistence** | Ensure all drawings, custom library items, and application states (like dark mode or grid settings) survive page refreshes. |
| **Export / Import** | Allow users to export individual sessions as `.excalidraw` JSON files or images (PNG/SVG), utilizing the built-in Excalidraw export functions. |

---

## 5. Local Storage Data Schema

To prevent hitting `localStorage` limits (typically 5MB) on a single massive key and to ensure fast loading times, the data should be relational rather than heavily nested.

```json
// Key: "app_sessions_metadata"
// Purpose: Populates the sidebar/dashboard quickly without loading heavy canvas data.
[
  {
    "id": "session-uuid-1",
    "title": "Database Architecture",
    "createdAt": "2026-05-30T10:00:00Z",
    "updatedAt": "2026-05-30T12:30:00Z"
  },
  {
    "id": "session-uuid-2",
    "title": "UI Wireframes",
    "createdAt": "2026-05-30T14:00:00Z",
    "updatedAt": "2026-05-30T14:15:00Z"
  }
]

// Key: "excalidraw_data_{session-uuid}"
// Purpose: Stores the actual canvas data for a specific session.
{
  "elements": [ ... ], 
  "appState": { 
    "viewBackgroundColor": "#ffffff",
    "currentItemFontFamily": 1
  },
  "files": { ... } 
}

```

---

## 6. Implementation Strategy & Phases

### Phase 1: Setup & Boilerplate

1. Initialize the Next.js project (`npx create-next-app@latest`).
2. Install the Excalidraw package: `npm install @excalidraw/excalidraw`.
3. Set up the base layout with a sidebar for navigation and a main content area for the canvas.

### Phase 2: State & Storage Management

1. Create utility functions or hooks for reading from and writing to `localStorage`.
2. Implement a `useSessions` hook to manage the array of session metadata (creating new IDs, updating titles, deleting sessions).
3. Establish routing or state logic so that clicking a session in the sidebar updates the "Active Session ID".

### Phase 3: Excalidraw Integration

1. Render the `<Excalidraw />` component dynamically (Excalidraw requires CSR - Client-Side Rendering. If using Next.js App Router, ensure the wrapper component has `"use client"` and dynamically import Excalidraw with `ssr: false`).
2. Pass the active session's data into the `initialData` prop of the Excalidraw component.
3. Implement a debounced `onChange` handler that takes the updated `elements` and `appState`, stringifies them, and saves them to the `excalidraw_data_{active_id}` key in local storage.

### Phase 4: Polish & Edge Cases

1. **Stale Data Handling:** Ensure that when switching between sessions, the Excalidraw component either fully remounts (using the `key` prop tied to the session ID) or uses the `updateScene` API to clear and populate the new elements.
2. **Storage Limits:** Implement error handling in case the user exceeds the 5MB `localStorage` limit, potentially warning them to clear old sessions or export them.