const fs = require("fs");
const path = require("path");

const portfolioModel = require("../models/portfolioModel");

const supabase = require("../config/supabase");

const STORAGE_BUCKET = "proquire-private";

/* =========================================================
   CREATE PORTFOLIO ITEM
========================================================= */

exports.createPortfolio = async (req, res) => {
  let uploadedImagePath = null;

  try {
    if (req.user.role !== "technician") {
      return res.status(403).json({
        message: "Only technician accounts can manage portfolios.",
      });
    }

    const userId = req.user.user_id;

    const technician = await portfolioModel.getTechnicianIdByUser(userId);

    if (!technician) {
      return res.status(404).json({
        message: "Technician profile not found.",
      });
    }

    const technician_id = technician.technician_id;
    const { title, project_description } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({
        message: "Portfolio title is required.",
      });
    }

    let image_path = null;

    if (req.file) {
      const extension = path.extname(req.file.originalname).toLowerCase();

      const filename = `${Date.now()}-${Math.round(Math.random() * 1e9)}${extension}`;

      uploadedImagePath = `portfolios/${filename}`;

      const { error: uploadError } = await supabase.storage
        .from(STORAGE_BUCKET)
        .upload(uploadedImagePath, req.file.buffer, {
          contentType: req.file.mimetype,
          upsert: false,
        });

      if (uploadError) {
        throw uploadError;
      }

      image_path = uploadedImagePath;
    }

    const result = await portfolioModel.createPortfolio(
      technician_id,
      title.trim(),
      image_path,
      project_description ? project_description.trim() : null,
    );

    return res.status(201).json({
      message: "Portfolio item created",
      portfolioId: result.insertId,
    });
  } catch (error) {
    console.error("Portfolio creation error:", error);

    // Remove uploaded image if database insertion fails.
    if (uploadedImagePath) {
      const { error: deleteError } = await supabase.storage
        .from(STORAGE_BUCKET)
        .remove([uploadedImagePath]);

      if (deleteError) {
        console.error("Supabase cleanup error:", deleteError.message);
      }
    }

    return res.status(500).json({
      message: "Error creating portfolio",
      error: error.message,
    });
  }
};

/* =========================================================
   GET PORTFOLIO BY TECHNICIAN
========================================================= */

exports.getPortfolioByTechnician = async (req, res) => {
  try {
    const technicianId = req.params.technicianId;

    const result = await portfolioModel.getPortfolioByTechnician(technicianId);

    const portfolioWithUrls = await Promise.all(
      result.map(async (item) => {
        let image_url = null;

        if (item.image_path && /^https?:\/\//i.test(item.image_path)) {
          image_url = item.image_path;
        } else if (item.image_path && !/^\/?uploads\//i.test(item.image_path)) {
          const storagePath = item.image_path.replace(/^\/+/, "");

          const { data, error } = await supabase.storage
            .from(STORAGE_BUCKET)
            .createSignedUrl(storagePath, 3600);

          if (error) {
            console.error("Portfolio signed URL error:", error.message);
          } else {
            image_url = data.signedUrl;
          }
        }

        return {
          ...item,
          image_url,
        };
      }),
    );

    return res.status(200).json(portfolioWithUrls);
  } catch (error) {
    console.log("Portfolio fetch error:", error);

    return res.status(500).json({
      message: "Error fetching portfolio",
      error,
    });
  }
};

/* =========================================================
   DELETE PORTFOLIO ITEM
========================================================= */

exports.deletePortfolio = async (req, res) => {
  try {
    if (req.user.role !== "technician") {
      return res.status(403).json({
        message: "Only technician accounts can manage portfolios.",
      });
    }

    const portfolioId = Number(req.params.portfolioId);

    if (!Number.isInteger(portfolioId) || portfolioId <= 0) {
      return res.status(400).json({
        message: "Invalid portfolio ID.",
      });
    }

    const result = await portfolioModel.deletePortfolio(
      portfolioId,
      req.user.user_id,
    );

    if (!result) {
      return res.status(404).json({
        message:
          "Portfolio item not found or you do not have permission to delete it.",
      });
    }

    if (result.imagePath) {
      const imagePath = result.imagePath;

      // New images stored in Supabase.
      if (imagePath.startsWith("portfolios/")) {
        const { error } = await supabase.storage
          .from(STORAGE_BUCKET)
          .remove([imagePath]);

        if (error) {
          console.error(
            "Supabase portfolio image deletion error:",
            error.message,
          );
        }
      }

      // Legacy images stored locally.
      else if (/^\/?uploads\/portfolios\//i.test(imagePath)) {
        const filename = path.basename(imagePath);

        const imageFilePath = path.join(
          __dirname,
          "..",
          "uploads",
          "portfolios",
          filename,
        );

        fs.unlink(imageFilePath, (err) => {
          if (err && err.code !== "ENOENT") {
            console.error("Legacy portfolio image deletion error:", err);
          }
        });
      }
    }

    return res.status(200).json({
      message: "Portfolio item deleted successfully.",
    });
  } catch (error) {
    console.error("Portfolio deletion error:", error);

    return res.status(500).json({
      message: "Error deleting portfolio item",
      error: error.message,
    });
  }
};
