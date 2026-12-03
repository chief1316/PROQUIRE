const express = require("express");

const router = express.Router();

const agencyController = require("../controllers/agencyController");

// Middleware
const verifyToken = require("../middleware/authMiddleware");
const isAdmin = require("../middleware/adminMiddleware");
const upload = require("../middleware/uploadMiddleware");

// ==========================================================
// Create agency profile
// ==========================================================

router.post(
  "/",
  verifyToken,
  upload.uploadMemory.single("logo"),
  agencyController.createAgency,
);

// ==========================================================
// Get all agencies
// ==========================================================

router.get("/", agencyController.getAllAgencies);

// ==========================================================
// Get logged-in agency
// ==========================================================

router.get("/me", verifyToken, agencyController.getMyAgency);

router.get(
  "/notifications",
  verifyToken,
  agencyController.getAgencyNotifications,
);

// ==========================================================
// Get pending agencies
// ADMIN ONLY
// ==========================================================

router.get(
  "/pending/list",
  verifyToken,
  isAdmin,
  agencyController.getPendingAgencies,
);

// ==========================================================
// View agency verification document
// ADMIN ONLY
// ==========================================================

router.get(
  "/documents/:id/file",
  verifyToken,
  isAdmin,
  agencyController.getAgencyDocumentFile,
);

// ==========================================================
// Verify agency
// ADMIN ONLY
// ==========================================================

router.patch(
  "/verify/:id",
  verifyToken,
  isAdmin,
  agencyController.verifyAgency,
);

router.post(
  "/documents/upload",
  verifyToken,
  upload.uploadMemory.single("document"),
  agencyController.uploadAgencyDocument,
);

router.get("/documents/my", verifyToken, agencyController.getMyAgencyDocuments);

router.patch(
  "/documents/:id/approve",
  verifyToken,
  isAdmin,
  agencyController.approveAgencyDocument,
);

router.patch(
  "/documents/:id/reject",
  verifyToken,
  isAdmin,
  agencyController.rejectAgencyDocument,
);

// ==========================================================
// Get agency by ID
// ==========================================================

router.get("/:id", agencyController.getAgencyById);

// ==========================================================
// Update agency
// ==========================================================

router.put(
  "/:id",
  verifyToken,
  upload.uploadMemory.single("logo"),
  agencyController.updateAgency,
);

// ==========================================================
// Delete agency
// ==========================================================

router.delete("/:id", verifyToken, agencyController.deleteAgency);

module.exports = router;
