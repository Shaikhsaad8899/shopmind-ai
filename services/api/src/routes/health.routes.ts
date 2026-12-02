import { Router } from "express";

import {
  getAiHealth,
  getHealth,
  getReadiness,
} from "../controllers/health.controller.js";

const router = Router();

router.get("/", getHealth);
router.get("/ready", getReadiness);
router.get("/ai", getAiHealth);

export default router;
