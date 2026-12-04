const express = require("express");
const path = require("path");
const multer = require("multer");
const fs = require("fs");
const FileType = require("file-type");
const router = express.Router();
const userController = require("../controllers/userController");
const matchmakerController = require("../controllers/matchmakerController");
const { matchPets } = require("../controllers/matchmakerController");
const { csrfSynchronisedProtection } = require("../middleware/csrf");
const pool = require('../config/database');
const { uploadReturnProof } = require("../config/upload");
const {uploadAdoptionDocument} = require("../config/upload");
const { logActivity, createNotification } = require("../controllers/adminController"); 
const { uploadToCloudinary } = require("../services/cloudinaryUpload");

const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        const dir = "uploads/avatars/"; 
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
        cb(null, dir); 
    },
    filename: function (req, file, cb) {
        const accountId = req.session?.accountId || "unknown";
        cb(null, `avatar-${accountId}-${Date.now()}${path.extname(file.originalname)}`);
    }
});

const upload = multer({ 
    storage: storage,
    limits: { fileSize: 2 * 1024 * 1024 }, 
    fileFilter: function (req, file, cb) {
        // if (!file.mimetype.startsWith("image/")) {
        //     return cb(new Error("Only image files are allowed!"), false);
        // }
        const allowedTypes = ["image/jpeg", "image/png"];

        if (!allowedTypes.includes(file.mimetype)) {
            return cb(new Error("Avatar must be a JPG or PNG image."), false);
        }
        cb(null, true);
    }
});

async function validateAvatarFile(file) {
  if (!file || !file.path) {
      return false;
  }

  // const detectedType = await fileTypeFromFile(file.path);
  const detectedType = await FileType.fromFile(file.path);

  if (!detectedType) {
      return false;
  }

  const allowedMimeTypes = [
      "image/jpeg",
      "image/png"
  ];

  return allowedMimeTypes.includes(detectedType.mime);
}

// Setup Multer storage para sa Donation Receipts
const receiptStorage = multer.diskStorage({
    destination: function (req, file, cb) {
        const dir = "uploads/receipts/";
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
        cb(null, dir);
    },
    filename: function (req, file, cb) {
        const accountId = req.session?.accountId || "guest";
        cb(null, `receipt-${accountId}-${Date.now()}${path.extname(file.originalname)}`);
    }
});

const uploadReceipt = multer({
    storage: receiptStorage,
    limits: { fileSize: 5 * 1024 * 1024 }, // 5MB Limit
    fileFilter: function (req, file, cb) {
        const allowedTypes = /jpeg|jpg|png|pdf/;
        const extName = allowedTypes.test(path.extname(file.originalname).toLowerCase());
        const mimeType = allowedTypes.test(file.mimetype);

        if (extName && mimeType) {
            return cb(null, true);
        }
        cb(new Error("Only images (JPG, PNG) and PDF files are allowed!"));
    }
});

const docStorage = multer.diskStorage({
  destination: function (req, file, cb) {
      const dir = "uploads/documents/";
      if (!fs.existsSync(dir)) {
          fs.mkdirSync(dir, { recursive: true });
      }
      cb(null, dir);
  },
  filename: function (req, file, cb) {
      const accountId = req.session?.accountId || "guest";
      cb(null, `doc-${accountId}-${Date.now()}${path.extname(file.originalname)}`);
  }
});

const uploadDoc = multer({
  storage: docStorage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB Limit
  fileFilter: function (req, file, cb) {
      const allowedTypes = /jpeg|jpg|png|pdf/;
      const extName = allowedTypes.test(path.extname(file.originalname).toLowerCase());
      const mimeType = allowedTypes.test(file.mimetype);

      if (extName && mimeType) {
          return cb(null, true);
      }
      cb(new Error("Only images (JPG, PNG) and PDF files are allowed!"));
  }
});
const kamustahanStorage = multer.diskStorage({
    destination: function (req, file, cb) {
        const dir = "uploads/kamustahan/";
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
        cb(null, dir);
    },
    filename: function (req, file, cb) {
        cb(null, `kamustahan-${Date.now()}${path.extname(file.originalname)}`);
    }
});

const uploadKamustahan = multer({ storage: kamustahanStorage });

function checkUserSession(req, res, next) {
    const isApi = req.originalUrl.startsWith("/api/");

    if (!req.session.accountId) {
        if (isApi) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized. Please log in."
            });
        }
        return res.redirect("/auth/login");
    }

    if (req.session.role !== "adopter") {
        if (isApi) {
            return res.status(403).json({
                success: false,
                message: "Forbidden. This resource is for adopters only."
            });
        }
        // HTML page → redirect sa tamang dashboard
        if (req.session.role === "organization") {
            return res.redirect("/org/dashboard");
        }
        if (req.session.role === "admin") {
            return res.redirect("/admin/dashboard");
        }
        return res.redirect("/auth/login");
    }

    next();
}
router.get("/api/pets", checkUserSession, userController.getAvailablePets);
router.get("/api/pets/:id", checkUserSession, userController.getPetById);
router.get("/api/user/favorites", checkUserSession, userController.getPetFavorites);
router.post("/api/user/favorites", checkUserSession, csrfSynchronisedProtection, userController.addPetFavorite);
router.delete("/api/user/favorites/:animalId", checkUserSession, csrfSynchronisedProtection, userController.removePetFavorite);
router.post("/api/matchmaking/repair",checkUserSession,matchmakerController.repairBehavior);
router.post( "/api/matchmaking", checkUserSession, matchmakerController.matchPets);
router.get("/dashboard", checkUserSession, (req, res) => {
  res.sendFile(path.join(__dirname, "../public/user/userDashboard.html"));
});
router.get("/sidebar", checkUserSession, (req, res) => {
  res.sendFile(path.join(__dirname, "../public/user/userSidebar.html"));
}); 
router.get("/header", checkUserSession, (req, res) => {
  res.sendFile(path.join(__dirname, "../public/user/userHeader.html"));
});
router.get("/adoption-hub", checkUserSession, (req, res) => {
  res.sendFile(path.join(__dirname, "../public/user/adoptionHub.html"));
});
router.get("/matchmaker", checkUserSession, (req, res) => {
  res.sendFile(path.join(__dirname, "../public/user/matchmaker.html"));
});
router.get("/application", checkUserSession, (req, res) => {
  res.sendFile(path.join(__dirname, "../public/user/application.html"));
});
router.get("/donation", checkUserSession, (req, res) => {
  res.sendFile(path.join(__dirname, "../public/user/donation.html"));
});
router.get("/cash-donation", checkUserSession, (req, res) => {
  res.sendFile(path.join(__dirname, "../public/user/cash-donation.html"));
});
router.get("/inkind-donation", checkUserSession, (req, res) => {
  res.sendFile(path.join(__dirname, "../public/user/inkind-donation.html"));
});
router.get("/kamustahan", checkUserSession, (req, res) => {
  res.sendFile(path.join(__dirname, "../public/user/kamustahan.html"));
});
router.get("/feedback", checkUserSession, (req, res) => {
  res.sendFile(path.join(__dirname, "../public/user/feedback.html"));
});
router.post("/api/feedback", checkUserSession, userController.submitFeedback);
router.get("/profile", checkUserSession, (req, res) => {
  res.sendFile(path.join(__dirname, "../public/user/userProfile.html"));
}); 

router.get("/api/user/applications", checkUserSession, userController.getUserApplications);

// GET: View handover proof (Adopter only)
router.get("/api/user/applications/:id/handover-proof", checkUserSession,
    async (req, res) => {
        try {
            const { id } = req.params;
            const accountId = req.session?.accountId;

            const [rows] = await pool.query(
                `SELECT app.handover_photo_path
                 FROM user_adoption_applications app
                 JOIN adopters ad ON app.adopter_id = ad.adopter_id
                 WHERE app.application_id = ?
                   AND ad.account_id = ?
                   AND app.handover_photo_path IS NOT NULL`,
                [id, accountId]
            );

            if (!rows.length) {
                return res.status(404).json({
                    success: false,
                    message: "Handover proof not found."
                });
            }

            const photoUrl = rows[0].handover_photo_path;

            // Cloudinary image URL
            if (
                typeof photoUrl === "string" &&
                /^https:\/\/res\.cloudinary\.com\//i.test(photoUrl)
            ) {
                return res.redirect(photoUrl);
            }

            const filename = path.basename(photoUrl);

            const newPath = path.join(
                __dirname,
                '..',
                'uploads',
                'pet-proof',
                filename
            );
            
            const oldPath = path.join(
                __dirname,
                '..',
                'private-uploads',
                'handover-proof',
                filename
            );
            
            // Support both newly uploaded and previously saved handover photos.
            const photoPath = fs.existsSync(newPath) ? newPath : oldPath;

            return res.sendFile(photoPath, (err) => {
                if (err && !res.headersSent) {
                    console.error("Adopter handover proof file error:", err);

                    res.status(404).json({
                        success: false,
                        message: "Handover proof image is unavailable."
                    });
                }
            });

        } catch (err) {
            console.error("Adopter handover proof error:", err);

            return res.status(500).json({
                success: false,
                message: "Unable to retrieve handover proof."
            });
        }
    }
);

// GET: View organization rejection proof (Adopter only)
router.get(
    "/api/user/return-requests/:id/rejection-proof",
    checkUserSession,
    async (req, res) => {
        try {
            const { id } = req.params;
            const accountId = req.session?.accountId;

            const [rows] = await pool.query(
                `SELECT r.org_reject_proof
                 FROM pet_return_requests r
                 JOIN user_adoption_applications app
                    ON r.application_id = app.application_id
                 JOIN adopters ad
                    ON app.adopter_id = ad.adopter_id
                 WHERE r.return_request_id = ?
                   AND ad.account_id = ?
                   AND r.status = 'Rejected'
                   AND r.org_reject_proof IS NOT NULL`,
                [id, accountId]
            );

            if (!rows.length) {
                return res.status(404).json({
                    success: false,
                    message: "Rejection proof not found."
                });
            }

            const photoUrl = rows[0].org_reject_proof;

            // Cloudinary image URL
            if (
                typeof photoUrl === "string" &&
                /^https:\/\/res\.cloudinary\.com\//i.test(photoUrl)
            ) {
                return res.redirect(photoUrl);
            }

            // Local image fallback
            const filename = path.basename(photoUrl);

            const photoPath = path.join(
                __dirname,
                '..',
                'uploads',
                'pet-proof',
                filename
            );

            if (!fs.existsSync(photoPath)) {
                return res.status(404).json({
                    success: false,
                    message: "Rejection proof image is unavailable."
                });
            }

            return res.sendFile(photoPath, (err) => {
                if (err && !res.headersSent) {
                    console.error("Adopter rejection proof file error:", err);

                    res.status(404).json({
                        success: false,
                        message: "Rejection proof image is unavailable."
                    });
                }
            });

        } catch (err) {
            console.error("Adopter rejection proof error:", err);

            return res.status(500).json({
                success: false,
                message: "Unable to retrieve rejection proof."
            });
        }
    }
);

// GET: View organization supporting proof (Adopter only)
router.get(
    "/api/user/return-requests/:id/supporting-proof",
    checkUserSession,
    async (req, res) => {
        try {
            const { id } = req.params;
            const accountId = req.session?.accountId;

            const [rows] = await pool.query(
                `SELECT r.organization_supporting_proof
                 FROM pet_return_requests r
                 JOIN user_adoption_applications app
                    ON r.application_id = app.application_id
                 JOIN adopters ad
                    ON app.adopter_id = ad.adopter_id
                 WHERE r.return_request_id = ?
                   AND ad.account_id = ?
                   AND r.request_initiator = 'Organization'
                   AND r.organization_supporting_proof IS NOT NULL`,
                [id, accountId]
            );

            if (!rows.length) {
                return res.status(404).json({
                    success: false,
                    message: "Organization supporting proof not found."
                });
            }

            const photoUrl = rows[0].organization_supporting_proof;

            // Cloudinary image URL
            if (
                typeof photoUrl === "string" &&
                /^https:\/\/res\.cloudinary\.com\//i.test(photoUrl)
            ) {
                return res.redirect(photoUrl);
            }

            // Local image fallback
            const filename = path.basename(photoUrl);

            const photoPath = path.join(
                __dirname,
                "..",
                "uploads",
                "pet-proof",
                filename
            );

            if (!fs.existsSync(photoPath)) {
                return res.status(404).json({
                    success: false,
                    message: "Supporting proof image is unavailable."
                });
            }

            return res.sendFile(photoPath, (err) => {
                if (err && !res.headersSent) {
                    console.error("Adopter supporting proof file error:", err);

                    res.status(404).json({
                        success: false,
                        message: "Supporting proof image is unavailable."
                    });
                }
            });

        } catch (err) {
            console.error("Adopter supporting proof error:", err);

            return res.status(500).json({
                success: false,
                message: "Unable to retrieve supporting proof."
            });
        }
    }
);

// GET: View organization receipt proof (Adopter only)
router.get(
    "/api/user/return-requests/:id/receipt-proof",
    checkUserSession,
    async (req, res) => {
        try {
            const { id } = req.params;
            const accountId = req.session?.accountId;

            const [rows] = await pool.query(
                `SELECT r.organization_received_photo
                 FROM pet_return_requests r
                 JOIN user_adoption_applications app
                    ON r.application_id = app.application_id
                 JOIN adopters ad
                    ON app.adopter_id = ad.adopter_id
                 WHERE r.return_request_id = ?
                   AND ad.account_id = ?
                   AND r.status = 'Returned'
                   AND r.organization_received_photo IS NOT NULL`,
                [id, accountId]
            );

            if (!rows.length) {
                return res.status(404).json({
                    success: false,
                    message: "Organization receipt proof not found."
                });
            }

            const photoUrl = rows[0].organization_received_photo;

            // Cloudinary image URL
            if (
                typeof photoUrl === "string" &&
                /^https:\/\/res\.cloudinary\.com\//i.test(photoUrl)
            ) {
                return res.redirect(photoUrl);
            }

            // Local image fallback
            const filename = path.basename(photoUrl);

            const photoPath = path.join(
                __dirname,
                '..',
                'uploads',
                'pet-proof',
                filename
            );

            if (!fs.existsSync(photoPath)) {
                return res.status(404).json({
                    success: false,
                    message: "Organization receipt proof image is unavailable."
                });
            }

            return res.sendFile(photoPath, (err) => {
                if (err && !res.headersSent) {
                    console.error("Adopter receipt proof file error:", err);

                    res.status(404).json({
                        success: false,
                        message: "Organization receipt proof image is unavailable."
                    });
                }
            });

        } catch (err) {
            console.error("Adopter receipt proof error:", err);

            return res.status(500).json({
                success: false,
                message: "Unable to retrieve organization receipt proof."
            });
        }
    }
);

// GET: View adopter's previous pet return request history
router.get(
    "/api/user/applications/:applicationId/return-request-history",
    checkUserSession,
    userController.getUserReturnRequestHistory
);


// GET: View previous return request proof (Adopter only)
router.get(
    "/api/user/return-request-history/:historyId/proof/:type",
    checkUserSession,
    async (req, res) => {
        try {
            const { historyId, type } = req.params;
            const accountId = req.session?.accountId;

            const allowedColumns = {
                adopter: "h.adopter_return_photo",
                organization: "h.organization_received_photo",
                rejection: "h.org_reject_proof"
            };

            const photoColumn = allowedColumns[type];

            if (!photoColumn) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid proof type."
                });
            }

            const [rows] = await pool.query(
                `
                SELECT ${photoColumn} AS photo_path
                FROM pet_return_history h
                INNER JOIN user_adoption_applications app
                    ON h.application_id = app.application_id
                INNER JOIN adopters ad
                    ON app.adopter_id = ad.adopter_id
                WHERE h.history_id = ?
                  AND ad.account_id = ?
                  AND ${photoColumn} IS NOT NULL
                `,
                [historyId, accountId]
            );

            if (!rows.length) {
                return res.status(404).json({
                    success: false,
                    message: "Historical proof not found."
                });
            }

            const photoUrl = rows[0].photo_path;

            // Cloudinary image URL
            if (
                typeof photoUrl === "string" &&
                /^https:\/\/res\.cloudinary\.com\//i.test(photoUrl)
            ) {
                return res.redirect(photoUrl);
            }

            // Local image fallback
            const filename = path.basename(photoUrl);

            const photoPath = path.join(
                __dirname,
                "..",
                "uploads",
                "pet-proof",
                filename
            );

            if (!fs.existsSync(photoPath)) {
                return res.status(404).json({
                    success: false,
                    message: "Historical proof image is unavailable."
                });
            }

            return res.sendFile(photoPath, (err) => {
                if (err && !res.headersSent) {
                    console.error("Historical proof file error:", err);

                    res.status(404).json({
                        success: false,
                        message: "Historical proof image is unavailable."
                    });
                }
            });

        } catch (err) {
            console.error("Historical proof retrieval error:", err);

            return res.status(500).json({
                success: false,
                message: "Unable to retrieve historical proof."
            });
        }
    }
);

router.get("/api/user/donations", checkUserSession, userController.getUserDonations);
router.get("/api/user/profile", checkUserSession, userController.getProfile);

router.post(
    "/api/user/profile/email-change/send-otp",
    checkUserSession,
    userController.sendProfileEmailChangeOtp
);

router.post(
    "/api/user/profile/email-change/verify-otp",
    checkUserSession,
    userController.verifyProfileEmailChangeOtp
);

router.post("/api/user/profile/update", checkUserSession, userController.updateProfile);
router.post("/api/user/profile/password", checkUserSession, userController.updatePassword);
router.post("/api/user/profile/verify-password", checkUserSession, userController.verifyPassword);
// Avatar route — keep only this one
// router.post( "/api/user/profile/avatar", checkUserSession, uploadAvatar.single("avatar"), userController.updateAvatar );
router.post(
  "/api/user/profile/avatar",
  checkUserSession,
  (req, res, next) => {
      // uploadAvatar.single("avatar")(req, res, async (err) => {
      upload.single("avatar")(req, res, async (err) => {

          if (err instanceof multer.MulterError) {
              return res.status(400).json({
                  success: false,
                  error: err.message
              });
          }

          if (err) {
              return res.status(400).json({
                  success: false,
                  error: err.message
              });
          }

          try {
              const isValidFile = await validateAvatarFile(req.file);

              if (!isValidFile) {
                  if (req.file?.path) {
                      fs.unlink(req.file.path, () => {});
                  }

                  return res.status(400).json({
                      success: false,
                      error: "Invalid file content. Please upload a valid JPG or PNG image."
                  });
              }

              next();

          } catch (error) {
              console.error("Avatar file validation error:", error);

              if (req.file?.path) {
                  fs.unlink(req.file.path, () => {});
              }

              return res.status(400).json({
                  success: false,
                  error: "Unable to validate the uploaded file.",
                  details: error.message
              });
          }
      });
  },
  userController.updateAvatar
);

router.get("/api/organizations", checkUserSession, userController.getOrganizations);
router.post( "/api/user/donation/cash", checkUserSession, uploadReceipt.single("receipt"), userController.submitCashDonation);
router.post('/api/user/donation/in-kind', checkUserSession, userController.submitInKindDonation);
router.get("/api/user/approved-pets", checkUserSession, userController.getApprovedAdoptedPets);
router.post( "/api/user/applications/:applicationId/return-request", checkUserSession, uploadReturnProof.single("adopterReturnPhoto"), userController.submitPetReturnRequest);
router.post("/api/user/applications/:applicationId/organization-return-response", checkUserSession, userController.respondToOrganizationPetReturnRequest);
router.get("/api/user/kamustahan-history", checkUserSession, userController.getKamustahanHistory);
router.post("/api/user/kamustahan", checkUserSession, uploadKamustahan.array("photos", 5), userController.submitKamustahanUpdate);

router.post(
    "/api/adoptions/submit-application",
    checkUserSession,
    (req, res, next) => {
        uploadAdoptionDocument.single("document")(req, res, (err) => {
            if (err) {
                return res.status(400).json({
                    status: "error",
                    message: err.message || "Invalid file uploaded."
                });
            }

            next();
        });
    },
    userController.submitAdoptionApplication
);

router.get('/check-applied/:petId', checkUserSession, userController.checkAppliedStatus);


router.patch('/api/user/applications/:id/cancel', checkUserSession, userController.cancelAdoptionApplication);


router.get("/api/user/recent-activities", checkUserSession, userController.getUserRecentActivities);


router.get("/api/user/upcoming-schedules", checkUserSession, userController.getUserUpcomingSchedules);

router.get("/api/organizations/:id", checkUserSession,  userController.getOrganizationById);

router.put('/api/user/kamustahan/:id', checkUserSession, uploadKamustahan.array('photos', 5), async (req, res) => {
    try {
        const updateId = req.params.id;
        const { update_text } = req.body;
        
        if (req.files && req.files.length > 0) {
             const photoPaths = await Promise.all(
                req.files.map(file =>
                    uploadToCloudinary(file, "pawpon/kamustahan")
                )
             );
            await pool.query(
                'UPDATE kamustahan_updates SET update_text = ?, photos = ? WHERE update_id = ?', 
                [update_text, JSON.stringify(photoPaths), updateId]
            );
        } else {
            await pool.query(
                'UPDATE kamustahan_updates SET update_text = ? WHERE update_id = ?', 
                [update_text, updateId]
            );
        }

        res.json({ success: true, message: 'Update successfully modified.' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ success: false, error: 'Server error' });
    }
});

router.get("/api/user/kamustahan-due", checkUserSession, userController.getKamustahanDue);

module.exports = router;
