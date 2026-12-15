import { cpSync } from "node:fs";
cpSync("node_modules/@mediapipe/selfie_segmentation", "public/segmentation", {recursive: true});
