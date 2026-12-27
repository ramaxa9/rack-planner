## Fork of Rack Planner

Rack Planner is a web-based tool designed to help you visually plan and organize your server racks. Whether you're working with a standard 19-inch rack or a smaller 10-inch mini rack, our tool provides a simple and intuitive interface to design your setup.

## Why
Because author activity was last year. But stil this is his project and all credits. https://github.com/plagosus/rack-planner

I will update sockets and parts library, in case some one want to help, fill free to open issue

# One important thing - this is vibe codding. But it works
## Features/improvements.
- **Visual Rack Planning:** Drag and drop components into a visual representation of your rack.
- **Support for Multiple Rack Sizes:** Plan for both 19-inch and 10-inch racks.
- **Component Library:** A library of common and generic rack-mountable items is available to get you started.
- **Rear/Front View** with clearer translucent outlines for parts mounted on the opposite face
- **Rack and part depths** in millimeters, including editable built-in part depths and live rack-depth updates
- **Side View** with front-mounted parts on the left, rear-mounted parts on the right, depth overlaps highlighted, and out-of-rack depth shown in red
- **Front/rear depth warnings** show overlap amounts and opposing parts or panels, and label both active- and opposite-side parts that extend beyond rack depth
- **Edit mounted part or panel name, depth, and color** without changing its library entry
- **Move opposite-side parts** by holding Shift while dragging them in front/rear views
- **Rearrange a full rack** by dragging a mounted part into occupied space; the planner reflows other mounted parts when a valid layout exists. Drops near the bottom snap to the lowest fitting slot, and an infeasible half-slot within a multi-unit part moves to the nearest feasible half
- **Import/export custom parts and the complete user library** (WIP)
- **Save/restore project** (WIP)
- **Export as pdf/png**
- **Custom panel designer** [Screenshot](panel_designer2.png) Design rack panels with grid-snapped SVG sockets. Add SVGs to `src/assets/sockets` using `NAME_WIDTHxHEIGHT[_IN|_OUT].svg`; the designer parses each filename to build the searchable socket catalog. Socket placements and quantities are saved with the panel.
- **Custom Items:** Create your own custom items for your 3D printed parts or DIY projects.
- **Work in Progress:** This is a working prototype with more features to come, including public profiles to share your rack setup with friends.
- **Docker** now mount data/ folder where database and uploaded images are stored

 # Plans

 - **Wiring/Patch**
 - **Reports** for patch/wiring, for custon panels


## Getting Started

These instructions will get you a copy of the project up and running on your local machine for development and testing purposes.

### Prerequisites

To run this project, you will need to have the following installed on your machine:

- **Node.js:** Version 22 or higher
- **npm:** Version 10.x or higher (or the version of npm that comes with your Node.js installation)

### Installation

1.  Clone the repository to your local machine:

    ```bash
    git clone https://github.com/ramaxa9/rack-planner.git
    ```

2.  Navigate to the project directory:

    ```bash
    cd rack-planner
    ```

3.  Install the dependencies:

    ```bash
    npm install
    ```

## Available Scripts

In the project directory, you can run the following commands:

### `npm run dev`

Runs the app in the development mode.
Open [http://localhost:5173](http://localhost:5173) to view it in the browser.

The page will reload if you make edits. You will also see any lint errors in the console.

### `npm run build`

Builds the app for production to the `dist` folder.
It correctly bundles React in production mode and optimizes the build for the best performance.

### `npm run lint`

Lints the project files for any code quality issues.

### `npm run preview`

Runs a local server to preview the production build. This is useful for testing the production build before deploying it.

## Docker

You can run the application using Docker, either by building it locally or pulling the pre-built image.

### Quick Start (Pre-built Image)

If you just want to run the application without downloading the source code, you can pull the image from [Docker Hub](https://hub.docker.com/r/ramaxa9/rack-planner):

1.  Make sure you have Docker installed.
2.  Run the following command:

    ```bash
    mkdir -p data
    docker run -d -p 1019:80 -v "$(pwd)/data:/data" ramaxa9/rack-planner:latest
    ```
*(You can change `1019` to any port you prefer, e.g., `-p 8080:80`.) The mounted folder stores the SQLite database and uploaded images.*

3.  Access the application at [http://localhost:1019](http://localhost:1019).

### Running Locally (From Source)

If you have cloned the repository and want to build the Docker image yourself:

1.  Make sure you have Docker installed and running.
2.  Run the following command:

    ```bash
    docker compose up --build -d
    ```

3.  Access the application at [http://localhost:1019](http://localhost:1019).

Compose mounts `./data` into the container. The SQLite database and uploaded image files are kept there; rack layouts and settings continue to be saved in each browser. On first startup with an empty database, the current browser's custom parts and panels are migrated from `localStorage`.

When developing without Docker, run `npm run server` in one terminal and `npm run dev` in another. The API stores its database and image files in the project’s `data` folder. The custom library is shared and writable by all site visitors, so restrict access if visitors should not be able to change it.
