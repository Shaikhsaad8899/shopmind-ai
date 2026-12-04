import { Router } from "express";
import healthRoutes from "./health.routes.js";
import authRoutes from "./auth.routes.js";

const router = Router();

router.use("/health", healthRoutes);
router.use("/auth", authRoutes);

export default router;
// Upcoming routes

// router.use("/users", userRoutes);
// router.use("/products", productRoutes);
// router.use("/orders", orderRoutes);
// router.use("/cart", cartRoutes);
// router.use("/payments", paymentRoutes);
// router.use("/ai", aiRoutes);
