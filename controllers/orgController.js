const pool = require("../config/database");
const { generateEmbedding } = require("../services/embeddingService");
const { logActivity, createNotification, notifyAllAdmins } = require("./adminController");
const { ensureAnimalImagesTable } = require("../models/animalImageModel");
const { uploadToCloudinary } = require("../services/cloudinaryUpload");

async function purgeExpiredTrash(organizationId) {
    const [expired] = await pool.query(
        `SELECT animal_id FROM animals 
         WHERE organization_id = ? 
           AND deleted_at IS NOT NULL 
           AND deleted_at < (NOW() - INTERVAL 30 DAY)`,
        [organizationId]
    );

    if (!expired.length) return;

    const ids = expired.map(r => r.animal_id);

    await pool.query(
        `DELETE FROM animal_medical_history WHERE animal_id IN (?)`,
        [ids]
    );
    await pool.query(
        `DELETE FROM animals WHERE animal_id IN (?)`,
        [ids]
    );
}

exports.addPet = async (req, res) => {
    try {
        await ensureAnimalImagesTable();

        const {
            name,
            species,
            gender,
            age,
            pet_description,
            health_status,
            vaccination_status,
            adoption_status,
            medical_history
        } = req.body;

        if (!name || !species || !gender || !age) {
            return res.status(400).json({
                success: false,
                message: "Please fill out all required fields (Pet Name, Species, Gender, Age Group)."
            });
        }

        // ==========================================
        // GET LOGGED-IN ORGANIZATION
        // ==========================================

        const [org] = await pool.query(
            `
            SELECT organization_id
            FROM organizations
            WHERE account_id = ?
            `,
            [req.session.accountId]
        );

        console.log("Organization Query Result:", org);

        if (!org.length) {
            return res.status(404).json({
                success: false,
                message: "Organization not found"
            });
        }

        const organization_id = org[0].organization_id;
        // ==========================================
        // IMAGE
        // ==========================================

        const uploadedImages = req.files || [];
        const requestedProfileIndex = Number(req.body.profileImageIndex);
        const profileImageIndex = Number.isInteger(requestedProfileIndex) &&
            requestedProfileIndex >= 0 &&
            requestedProfileIndex < uploadedImages.length
            ? requestedProfileIndex
            : 0;
        const image_path = uploadedImages[profileImageIndex]?.path || null;

        // ==========================================
        // INSERT PET
        // ==========================================

        const [result] = await pool.query(
            `
            INSERT INTO animals
            (
                organization_id,
                name,
                species,
                gender,
                age,
                pet_description,
                health_status,
                vaccination_status,
                adoption_status,
                image_path
            )
            VALUES (?,?,?,?,?,?,?,?,?,?)
            `,
            [
                organization_id,
                name,
                species,
                gender,
                age,
                pet_description || null,
                health_status || "Healthy",
                vaccination_status || "Unknown",
                adoption_status || "Available",
                image_path
            ]
        );

        console.log("Insert Result:", result);

        const animal_id = result.insertId;

        const additionalImages = uploadedImages.filter((_, index) => index !== profileImageIndex);
        if (additionalImages.length) {
            await pool.query(
                `INSERT INTO animal_images (animal_id, image_path) VALUES ?`,
                [additionalImages.map(file => [animal_id, file.path])]
            );
        }

        // ==========================================
        // SAVE ADOPTER DETAILS IF ADOPTED
        // ==========================================

        if (adoption_status === "Adopted" && req.body.adopter_full_name) {

            const phPhoneRegex = /^09\d{9}$/;

            const contactNum = req.body.adopter_contact_number
                ? req.body.adopter_contact_number.trim()
                : "";

            const emergencyNum = req.body.adopter_emergency_phone
                ? req.body.adopter_emergency_phone.trim()
                : "";

            if (!phPhoneRegex.test(contactNum)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid Contact Number. It must be an 11-digit Philippine mobile number starting with 09."
                });
            }

            if (!phPhoneRegex.test(emergencyNum)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid Emergency Phone Number. It must be an 11-digit Philippine mobile number starting with 09."
                });
            }


            const snapshotData = {
                full_name: req.body.adopter_full_name || null,
                contact_number: req.body.adopter_contact_number || null,
                email: req.body.adopter_email || null,
                full_address: req.body.adopter_full_address || null,
                civil_status: req.body.adopter_civil_status || null,
                age: req.body.adopter_age || null,
                occupation: req.body.adopter_occupation || null
            };

            await pool.query(
                `
                INSERT INTO user_adoption_applications
                (
                    adopter_id,
                    organization_id,
                    animal_id,
                    applicant_snapshot,
                    adoption_intent,
                    emergency_name,
                    emergency_phone,
                    emergency_relation,
                    document_path,
                    status,
                    created_at,
                    updated_at
                )
                VALUES (
                    NULL,
                    ?, ?, ?, ?,
                    ?, ?, ?,
                    NULL,
                    'Approved',
                    NOW(),
                    NOW()
                )
                `,
                [
                    organization_id,
                    animal_id,
                    JSON.stringify(snapshotData),
                    (req.body.adopter_adoption_intent && req.body.adopter_adoption_intent.trim() !== "") ? req.body.adopter_adoption_intent.trim() : null,
                    req.body.adopter_emergency_name || null,
                    req.body.adopter_emergency_phone || null,
                    req.body.adopter_emergency_relation || null
                ]
            );
        }
        // ==========================================
        // GENERATE EMBEDDING
        // ==========================================
        try {
        console.log("========================================");
        console.log("GENERATING PET EMBEDDING");
        console.log("========================================");

        const embeddingResult = await generateEmbedding(
            pet_description || ""
        );

        console.log("EMBEDDING MODEL USED:", embeddingResult.model);
        console.log("EMBEDDING DIMENSION:", embeddingResult.dimension);
        console.log("EMBEDDING GENERATED:", Array.isArray(embeddingResult.embedding));

        const embedding = embeddingResult.embedding;
        const modelName = embeddingResult.model;

        if (
            !Array.isArray(embedding) ||
            embedding.length !== 384
        ) {
            throw new Error(
                `Invalid embedding. Expected 384 dimensions but received ${
                    Array.isArray(embedding)
                        ? embedding.length
                        : "non-array"
                }.`
            );
        }

        await pool.query(
            `
            INSERT INTO animal_embeddings
            (
                animal_id,
                embedding,
                model_name
            )
            VALUES (?, ?, ?)
            `,
            [
                animal_id,
                JSON.stringify(embedding),
                embeddingResult.model
            ]
        );

        console.log("EMBEDDING SAVED SUCCESSFULLY");
        console.log("MODEL:", embeddingResult.model);
        console.log("DIMENSION:", embedding.length);
        console.log("========================================");

        } catch (embedErr) {
            console.warn(
                "⚠️ Embedding service offline or skipped:",
                embedErr.message
            );
        }
        // ==========================================
        // MEDICAL HISTORY
        // ==========================================
        const medicalHistory = medical_history
            ? JSON.parse(medical_history)
            : [];
        for (const medical of medicalHistory) {
            await pool.query(
                `
                INSERT INTO animal_medical_history
                (
                    animal_id,
                    treatment,
                    administered_date,
                    administered_by
                )
                VALUES (?, ?, ?, ?)
                `,
                [
                    animal_id,
                    medical.treatment,
                    medical.administered_date,
                    medical.administered_by
                ]
            );
        }
        // ==========================================
        // SUCCESS
        // ==========================================
        //log activity
        await logActivity(req.session.accountId, "pet_created", "pet", animal_id, name);
        
        res.json({
            success: true,
            message: "Pet added successfully"
        });
    } catch (error) {
        console.error("========== PET INSERT ERROR ==========");
        console.error(error);
        res.status(500).json({
            success: false,
            message: error.message ||
                "Failed to add pet. Please make sure all required fields are complete."
        });
    }
};
// ==========================================
// GET PETS
// =========================================
exports.getPets = async (req, res) => {
    try {
        const [org] = await pool.query(
            `
            SELECT organization_id
            FROM organizations
            WHERE account_id = ?
            `,
            [req.session.accountId]
        );
        if (!org.length) {
            return res.json({
                success: false,
                message: "Organization not found"
            });
        }
        const organization_id = org[0].organization_id;

        // I-clear muna ang mga trash entries na sobra na sa 30 araw
        await purgeExpiredTrash(organization_id);

        const [pets] = await pool.query(
            `
            SELECT *
            FROM animals
            WHERE organization_id = ?
             AND deleted_at IS NULL
            ORDER BY animal_id DESC
            `,
            [organization_id]
        );
        res.json({
            success: true,
            pets
        });

    } catch (err) {
        console.error(err);
        res.status(500).json({
            success: false,
            message: "Unable to load pets."
        });
    }
};

// ==========================================
// GET PET DETAILS
// ==========================================
exports.getPetDetails = async (req, res) => {
    try {
        await ensureAnimalImagesTable();

        const [org] = await pool.query(
            `
            SELECT organization_id
            FROM organizations
            WHERE account_id = ?
            `,
            [req.session.accountId]
        );

        if (!org.length) {
            return res.json({
                success: false,
                message: "Organization not found."
            });
        }

        const organization_id = org[0].organization_id;

        const [rows] = await pool.query(
            `
            SELECT *
            FROM animals
            WHERE animal_id = ?
              AND organization_id = ?
            `,
            [
                req.params.id,
                organization_id
            ]
        );
        if (!rows.length) {
            return res.json({
                success: false,
                message: "Pet not found or unauthorized access."
            });
        }
        // =========================================
        // MEDICAL HISTORY
        // ==========================================
        const [medical] = await pool.query(
            `
            SELECT
                medical_id,
                animal_id,
                treatment,
                DATE_FORMAT(
                    administered_date,
                    '%Y-%m-%d'
                ) AS administered_date,
                administered_by
            FROM animal_medical_history
            WHERE animal_id = ?
            ORDER BY administered_date DESC
            `,
            [req.params.id]
        );
        rows[0].medical_history = medical;
        const [additionalImages] = await pool.query(
            `SELECT image_path FROM animal_images WHERE animal_id = ? ORDER BY image_id`,
            [req.params.id]
        );
        rows[0].images = [
            ...(rows[0].image_path ? [rows[0].image_path] : []),
            ...additionalImages.map(image => image.image_path)
        ];
        res.json({
            success: true,
            pet: rows[0]
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({
            success: false,
            message: "Server error"
        });
    }
};
// ==========================================
// UPDATE PET
// ==========================================
exports.updatePet = async (req, res) => {
    try {
        await ensureAnimalImagesTable();

        const id = req.params.id;
        const {
            name,
            species,
            gender,
            age,
            pet_description,
            health_status,
            vaccination_status,
            adoption_status,
            medical_history
        } = req.body;
        // ==========================================
        // GET LOGGED-IN ORGANIZATION
        // ==========================================
        const [organizations] = await pool.query(
            `
            SELECT organization_id
            FROM organizations
            WHERE account_id = ?
            `,
            [req.session.accountId]
        );
        if (!organizations.length) {
            return res.status(403).json({
                success: false,
                message: "Organization not found."
            });
        }
        const organizationId =
            organizations[0].organization_id;

        const [existingPets] = await pool.query(
            `SELECT image_path FROM animals WHERE animal_id = ? AND organization_id = ?`,
            [id, organizationId]
        );
        if (!existingPets.length) {
            return res.status(404).json({
                success: false,
                message: "Pet not found or does not belong to your organization."
            });
        }

        const uploadedImages = req.files || [];
        const [storedImages] = await pool.query(
            `SELECT image_path FROM animal_images WHERE animal_id = ? ORDER BY image_id`,
            [id]
        );
        const existingImagePaths = [
            ...(existingPets[0].image_path ? [existingPets[0].image_path] : []),
            ...storedImages.map(image => image.image_path)
        ];
        let retainedImagePaths = existingImagePaths;

        if (req.body.retainedImagePaths !== undefined) {
            try {
                retainedImagePaths = JSON.parse(req.body.retainedImagePaths);
            } catch {
                return res.status(400).json({
                    success: false,
                    message: "Invalid retained pet image list."
                });
            }

            if (
                !Array.isArray(retainedImagePaths) ||
                new Set(retainedImagePaths).size !== retainedImagePaths.length ||
                retainedImagePaths.some(imagePath =>
                    typeof imagePath !== "string" ||
                    !existingImagePaths.includes(imagePath)
                )
            ) {
                return res.status(400).json({
                    success: false,
                    message: "One or more selected pet images are invalid."
                });
            }
        }

        if (retainedImagePaths.length + uploadedImages.length > 10) {
            return res.status(400).json({
                success: false,
                message: "A pet can have up to 10 photos."
            });
        }

        const requestedProfileType = req.body.profileImageType;
        const requestedProfileIndex = Number(req.body.profileImageIndex);
        let profileImagePath = null;
        let profileUploadIndex = -1;

        if (requestedProfileType === "existing") {
            profileImagePath = req.body.profileImagePath;
            if (!retainedImagePaths.includes(profileImagePath)) {
                return res.status(400).json({
                    success: false,
                    message: "The selected profile picture must be kept in the gallery."
                });
            }
        } else if (uploadedImages.length) {
            profileUploadIndex = requestedProfileType === "new" &&
                Number.isInteger(requestedProfileIndex) &&
                requestedProfileIndex >= 0 &&
                requestedProfileIndex < uploadedImages.length
                ? requestedProfileIndex
                : 0;
            profileImagePath = uploadedImages[profileUploadIndex].path;
        } else {
            profileImagePath = retainedImagePaths[0] || null;
        }
        // ==========================================
        // UPDATE PET
        // ==========================================
        let updateSQL = `
            UPDATE animals
            SET
                name = ?,
                species = ?,
                gender = ?,
                age = ?,
                pet_description = ?,
                health_status = ?,
                vaccination_status = ?,
                adoption_status = ?
        `;
        const values = [
            name,
            species,
            gender,
            age,
            pet_description || null,
            health_status,
            vaccination_status,
            adoption_status
        ];
        // ==========================================
        // Use the selected image as primary; retained images are saved in gallery below.
        // ==========================================
        updateSQL += `,
            image_path = ?
        `;
        values.push(profileImagePath);
        updateSQL += `
            WHERE animal_id = ?
              AND organization_id = ?
        `;
        values.push(id);
        values.push(organizationId);
        const additionalImagePaths = [
            ...retainedImagePaths.filter(imagePath => imagePath !== profileImagePath),
            ...uploadedImages
                .filter((_, index) => index !== profileUploadIndex)
                .map(file => file.path)
        ];

        const connection = await pool.getConnection();
        try {
            await connection.beginTransaction();
            const [result] = await connection.query(updateSQL, values);
            // ==========================================
            // CHECK PET
            // ==========================================
            if (result.affectedRows === 0) {
                return res.status(404).json({
                    success: false,
                    message: "Pet not found or does not belong to your organization."
                });
            }
            await connection.query(
                `DELETE FROM animal_images WHERE animal_id = ?`,
                [id]
            );
            if (additionalImagePaths.length) {
                await connection.query(
                    `INSERT INTO animal_images (animal_id, image_path) VALUES ?`,
                    [additionalImagePaths.map(imagePath => [id, imagePath])]
                );
            }
            await connection.commit();
        } catch (error) {
            try {
                await connection.rollback();
            } catch (rollbackError) {
                console.error("Failed to roll back pet image update:", rollbackError);
            }
            throw error;
        } finally {
            connection.release();
        }

         // ==========================================
        // SAVE ADOPTER DETAILS IF ADOPTED
        // ==========================================
        if (adoption_status === "Adopted" && req.body.adopter_full_name) {

            const phPhoneRegex = /^09\d{9}$/;

            const contactNum = req.body.adopter_contact_number
                ? req.body.adopter_contact_number.trim()
                : "";

            const emergencyNum = req.body.adopter_emergency_phone
                ? req.body.adopter_emergency_phone.trim()
                : "";

            if (!phPhoneRegex.test(contactNum)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid Contact Number. It must be an 11-digit Philippine mobile number starting with 09."
                });
            }

            if (!phPhoneRegex.test(emergencyNum)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid Emergency Phone Number. It must be an 11-digit Philippine mobile number starting with 09."
                });
            }

            const adoptionIntentValue = (req.body.adopter_adoption_intent && req.body.adopter_adoption_intent.trim() !== "") 
            ? req.body.adopter_adoption_intent.trim() 
            : null;

            // Check muna kung may existing manual application record na para sa pet na ito
            const [existingSnapshot] = await pool.query(
                `SELECT application_id FROM user_adoption_applications WHERE animal_id = ? AND adopter_id IS NULL LIMIT 1`,
                [id]
            );

            const snapshotData = {
                full_name: req.body.adopter_full_name || null,
                contact_number: req.body.adopter_contact_number || null,
                email: req.body.adopter_email || null,
                full_address: req.body.adopter_full_address || null,
                civil_status: req.body.adopter_civil_status || null,
                age: req.body.adopter_age || null,
                occupation: req.body.adopter_occupation || null
            };

            if (existingSnapshot.length) {
                // May existing manual record na — I-update na lang ito
                await pool.query(
                    `
                    UPDATE user_adoption_applications
                    SET
                        applicant_snapshot = ?,
                        adoption_intent = ?,
                        emergency_name = ?,
                        emergency_phone = ?,
                        emergency_relation = ?,
                        status = 'Approved',
                        updated_at = NOW()
                    WHERE application_id = ?
                    `,
                    [
                        JSON.stringify(snapshotData),
                        adoptionIntentValue,
                        req.body.adopter_emergency_name || null,
                        req.body.adopter_emergency_phone || null,
                        req.body.adopter_emergency_relation || null,
                        existingSnapshot[0].application_id
                    ]
                );
            } else {
                // Walang existing record — gumawa ng bago
                await pool.query(
                    `
                    INSERT INTO user_adoption_applications
                    (
                        adopter_id,
                        organization_id,
                        animal_id,
                        applicant_snapshot,
                        adoption_intent,
                        emergency_name,
                        emergency_phone,
                        emergency_relation,
                        document_path,
                        status,
                        created_at,
                        updated_at
                    )
                    VALUES (
                        NULL,
                        ?, ?, ?, ?,
                        ?, ?, ?,
                        NULL,
                        'Approved',
                        NOW(),
                        NOW()
                    )
                    `,
                    [
                        organizationId,
                        id,
                        JSON.stringify(snapshotData),
                        adoptionIntentValue,
                        req.body.adopter_emergency_name || null,
                        req.body.adopter_emergency_phone || null,
                        req.body.adopter_emergency_relation || null
                    ]
                );
            }
        }

        // ==========================================
        // UPDATE EMBEDDING
        // ==========================================
        try {
            const { embedding, model } = await generateEmbedding(
                pet_description || ""
            );
            await pool.query(
                `
                INSERT INTO animal_embeddings
                (
                    animal_id,
                    embedding,
                    model_name
                )
                VALUES (?, ?, ?)

                ON DUPLICATE KEY UPDATE
                    embedding = VALUES(embedding),
                    model_name = VALUES(model_name),
                    updated_at = CURRENT_TIMESTAMP
                `,
                [
                    id,
                    JSON.stringify(embedding),
                    model
                ]
            );

        } catch (embedErr) {

            console.warn(
                "⚠️ Embedding service offline or skipped:",
                embedErr.message
            );
        }

        // ==========================================
        // UPDATE MEDICAL HISTORY
        // ==========================================

        const medical = medical_history
            ? JSON.parse(medical_history)
            : [];

        await pool.query(
            `
            DELETE FROM animal_medical_history
            WHERE animal_id = ?
            `,
            [id]
        );

        for (const m of medical) {
            await pool.query(
                `
                INSERT INTO animal_medical_history
                (
                    animal_id,
                    treatment,
                    administered_date,
                    administered_by
                )
                VALUES (?, ?, ?, ?)
                `,
                [
                    id,
                    m.treatment,
                    m.administered_date,
                    m.administered_by
                ]
            );
        }
        // ==========================================
        // SUCCESS
        // ==========================================
        await logActivity(req.session.accountId, "pet_updated", "pet", id);

        res.json({
            success: true,
            message: "Pet updated successfully."
        });

    } catch (err) {

        console.error("UPDATE PET ERROR:", err);

        res.status(500).json({
            success: false,
            message: err.message
        });
    }
};
exports.deletePet = async (req, res) => {
    try {
        const { id } = req.params;

        // Get logged-in organization
        const [organizations] = await pool.query(
            "SELECT organization_id FROM organizations WHERE account_id = ?",
            [req.session.accountId]
        );

        if (!organizations.length) {
            return res.status(403).json({
                success: false,
                message: "Organization not found."
            });
        }

        const organizationId = organizations[0].organization_id;

        // Delete medical history
        // await pool.query(
        //     "DELETE FROM animal_medical_history WHERE animal_id = ?",
        //     [id]
        // );

        // // Delete pet (ensure ownership)
        // const [result] = await pool.query(
        //     "DELETE FROM animals WHERE animal_id = ? AND organization_id = ?",
        //     [id, organizationId]
        // );

        // if (result.affectedRows === 0) {
        //     return res.status(404).json({
        //         success: false,
        //         message: "Pet not found or does not belong to your organization."
        //     });
        // }

        // I-move sa Recycle Bin (soft delete) sa halip na tanggalin agad. 
        // Hindi na natin binabago ang animal_medical_history o adoption_status dito
        // para kumpleto pa rin ang record kapag na-restore.

        // Prevent deleting if the pet has a scheduled interview
        const [scheduledInterview] = await pool.query(
            `SELECT app.application_id
            FROM user_adoption_applications app
            INNER JOIN application_interviews i
                ON app.application_id = i.application_id
            WHERE app.animal_id = ?
            AND app.status = 'Interview Scheduled'
            AND i.interview_date IS NOT NULL
            AND i.interview_time IS NOT NULL
            LIMIT 1`,
            [id]
        );

        if (scheduledInterview.length > 0) {
            return res.status(409).json({
                success: false,
                message: "Cannot delete this pet because it has a scheduled interview. Please complete or cancel the scheduled interview first."
            });
        }
        
        const [result] = await pool.query(
            `UPDATE animals 
             SET deleted_at = NOW() 
             WHERE animal_id = ? AND organization_id = ? AND deleted_at IS NULL`,
            [id, organizationId]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: "Pet not found or does not belong to your organization."
            });
        }

        await logActivity(req.session.accountId, "pet_deleted", "pet", id);

        res.json({
            success: true,
            message: "Pet moved to Recycle Bin. You can restore it within 30 days."
        });

    } catch (err) {
        console.error("DELETE PET ERROR:", err);
        res.status(500).json({
            success: false,
            message: err.message
        });
    }
};

// ==========================================
// GET RECYCLE BIN (Deleted Pets)
// ==========================================
exports.getDeletedPets = async (req, res) => {
    try {
        const [org] = await pool.query(
            `SELECT organization_id FROM organizations WHERE account_id = ?`,
            [req.session.accountId]
        );

        if (!org.length) {
            return res.json({ success: false, message: "Organization not found" });
        }

        const organizationId = org[0].organization_id;

        // I-clear muna ang expired trash bago kunin ang listahan
        await purgeExpiredTrash(organizationId);

        const [pets] = await pool.query(
            `SELECT *, 
                    DATEDIFF((deleted_at + INTERVAL 30 DAY), NOW()) AS days_left
             FROM animals
             WHERE organization_id = ?
               AND deleted_at IS NOT NULL
             ORDER BY deleted_at DESC`,
            [organizationId]
        );

        res.json({ success: true, pets });
    } catch (err) {
        console.error("GET DELETED PETS ERROR:", err);
        res.status(500).json({ success: false, message: "Unable to load recycle bin." });
    }
};

// ==========================================
// RESTORE PET FROM RECYCLE BIN
// ==========================================
exports.restorePet = async (req, res) => {
    try {
        const { id } = req.params;

        const [org] = await pool.query(
            `SELECT organization_id FROM organizations WHERE account_id = ?`,
            [req.session.accountId]
        );

        if (!org.length) {
            return res.status(403).json({ success: false, message: "Organization not found." });
        }

        const organizationId = org[0].organization_id;

        const [result] = await pool.query(
            `UPDATE animals 
             SET deleted_at = NULL 
             WHERE animal_id = ? AND organization_id = ? AND deleted_at IS NOT NULL`,
            [id, organizationId]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: "Pet not found in Recycle Bin or does not belong to your organization."
            });
        }

        res.json({ success: true, message: "Pet restored successfully." });
    } catch (err) {
        console.error("RESTORE PET ERROR:", err);
        res.status(500).json({ success: false, message: err.message });
    }
};

// ==========================================
// PERMANENTLY DELETE PET (Recycle Bin only)
// ==========================================
exports.permanentlyDeletePet = async (req, res) => {
    try {
        const { id } = req.params;

        const [org] = await pool.query(
            `SELECT organization_id FROM organizations WHERE account_id = ?`,
            [req.session.accountId]
        );

        if (!org.length) {
            return res.status(403).json({ success: false, message: "Organization not found." });
        }

        const organizationId = org[0].organization_id;

        // SAFETY: puwede lang i-permanent delete kung nasa Recycle Bin na talaga (may deleted_at)
        // Pinipigilan nito ang direct/skip-the-bin na pag-delete kahit sa direktang API call.
        const [pet] = await pool.query(
            `SELECT animal_id FROM animals 
             WHERE animal_id = ? AND organization_id = ? AND deleted_at IS NOT NULL`,
            [id, organizationId]
        );

        if (!pet.length) {
            return res.status(404).json({
                success: false,
                message: "Pet not found in Recycle Bin. Move it to the Recycle Bin first before permanent deletion."
            });
        }

        await pool.query(`DELETE FROM animal_medical_history WHERE animal_id = ?`, [id]);
        await pool.query(`DELETE FROM animals WHERE animal_id = ? AND organization_id = ?`, [id, organizationId]);

        res.json({ success: true, message: "Pet permanently deleted." });
    } catch (err) {
        console.error("PERMANENT DELETE PET ERROR:", err);
        res.status(500).json({ success: false, message: err.message });
    }
};

exports.getPaymentInfo = async (req, res) => {
    try {

        // =====================================================
        // CHECK SESSION
        // =====================================================

        if (
            !req.session ||
            !req.session.accountId
        ) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized access."
            });
        }

        // =====================================================
        // GET PAYMENT INFORMATION
        // =====================================================

        const [rows] = await pool.query(
            `
            SELECT
                o.organization_id,
                o.organization_name,
                o.contact_number,

                /* GCash */
                p.payment_id,
                p.gcash_name,
                p.gcash_number,
                p.qr_code,

                /* Maya */
                p.maya_name,
                p.maya_number,
                p.maya_qr_code,

                /* Active Payment Method */
                p.payment_method,

                /* In-Kind */
                d.dropoff_location_name,
                d.dropoff_address,
                d.dropoff_hours,
                d.dropoff_notes,
                d.dropoff_image

            FROM organizations o

            LEFT JOIN organization_payment_details p
                ON o.organization_id = p.organization_id

            LEFT JOIN organization_dropoff_details d
                ON o.organization_id = d.organization_id

            WHERE o.account_id = ?

            ORDER BY p.payment_id DESC

            LIMIT 1
            `,
            [
                req.session.accountId
            ]
        );

        // =====================================================
        // CHECK DATA
        // =====================================================

        if (!rows.length) {
            return res.status(404).json({
                success: false,
                message:
                    "Organization details not found."
            });
        }

        const orgData = rows[0];

        // =====================================================
        // NORMALIZE PAYMENT METHOD
        // =====================================================

        let paymentMethod =
            orgData.payment_method
                ? String(
                    orgData.payment_method
                ).toLowerCase().trim()
                : "";

        // Fallback for old records
        if (
            paymentMethod !== "maya" &&
            paymentMethod !== "gcash"
        ) {

            if (
                orgData.maya_name ||
                orgData.maya_number ||
                orgData.maya_qr_code
            ) {
                paymentMethod = "maya";
            } else {
                paymentMethod = "gcash";
            }
        }

        orgData.payment_method =
            paymentMethod;

        // =====================================================
        // FORMAT GCASH QR
        // =====================================================

        if (
            orgData.qr_code &&
            !orgData.qr_code.startsWith("/") &&
            !orgData.qr_code.startsWith("http")
        ) {
            orgData.qr_code =
                `/uploads/qr/${orgData.qr_code}`;
        }

        // =====================================================
        // FORMAT MAYA QR
        // =====================================================

        if (
            orgData.maya_qr_code &&
            !orgData.maya_qr_code.startsWith("/") &&
            !orgData.maya_qr_code.startsWith("http")
        ) {
            orgData.maya_qr_code =
                `/uploads/qr/${orgData.maya_qr_code}`;
        }

        // =====================================================
        // FORMAT DROP-OFF IMAGE
        // =====================================================

        if (
            orgData.dropoff_image &&
            !orgData.dropoff_image.startsWith("/") &&
            !orgData.dropoff_image.startsWith("http")
        ) {
            orgData.dropoff_image =
                `/uploads/qr/${orgData.dropoff_image}`;
        }

        // =====================================================
        // RESPONSE
        // =====================================================

        return res.json({
            success: true,
            data: orgData
        });

    } catch (err) {

        console.error(
            "Get Payment Info Error:",
            err
        );

        return res.status(500).json({
            success: false,
            message:
                "Unable to load payment details."
        });
    }
};

exports.updatePaymentInfo = async (req, res) => {
    try {

        // =====================================================
        // CHECK SESSION
        // =====================================================

        if (
            !req.session ||
            !req.session.accountId
        ) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized access."
            });
        }

        // =====================================================
        // GET FORM DATA
        // =====================================================

        const {
            gcash_name,
            gcash_number,

            maya_name,
            maya_number,

            contact_number,

            payment_method,

            // =================================================
            // IN-KIND
            // =================================================
            dropoff_location_name,
            dropoff_address,
            dropoff_hours,
            dropoff_notes,
            active_tab

        } = req.body;

        // =====================================================
        // NORMALIZE PAYMENT METHOD
        // =====================================================

        const selectedPaymentMethod =
            String(
                payment_method || "gcash"
            )
                .toLowerCase()
                .trim() === "maya"
                ? "maya"
                : "gcash";

        // =====================================================
        // GET ORGANIZATION
        // =====================================================

        const [org] = await pool.query(
            `
            SELECT organization_id
            FROM organizations
            WHERE account_id = ?
            LIMIT 1
            `,
            [
                req.session.accountId
            ]
        );

        if (!org.length) {
            return res.status(404).json({
                success: false,
                message: "Organization not found."
            });
        }

        const organization_id =
            org[0].organization_id;

        // =====================================================
        // UPDATE CONTACT NUMBER
        // =====================================================

        await pool.query(
            `
            UPDATE organizations
            SET contact_number = ?
            WHERE organization_id = ?
            `,
            [
                contact_number &&
                String(contact_number).trim()
                    ? String(contact_number).trim()
                    : null,

                organization_id
            ]
        );

        // =====================================================
        // GET EXISTING PAYMENT DATA
        // =====================================================

        const [existingRows] =
            await pool.query(
                `
                SELECT
                    payment_id,

                    gcash_name,
                    gcash_number,
                    qr_code,

                    maya_name,
                    maya_number,
                    maya_qr_code,

                    payment_method

                FROM organization_payment_details

                WHERE organization_id = ?

                ORDER BY payment_id DESC

                LIMIT 1
                `,
                [
                    organization_id
                ]
            );

        const existing =
            existingRows.length
                ? existingRows[0]
                : null;

        // =====================================================
        // GET EXISTING IN-KIND DATA
        // =====================================================

        const [existingDropoffRows] =
            await pool.query(
                `
                SELECT
                    dropoff_location_name,
                    dropoff_address,
                    dropoff_hours,
                    dropoff_notes,
                    dropoff_image

                FROM organization_dropoff_details

                WHERE organization_id = ?

                LIMIT 1
                `,
                [
                    organization_id
                ]
            );

        const existingDropoff =
            existingDropoffRows.length
                ? existingDropoffRows[0]
                : null;
        
        // =====================================================
        // FILES — SAVE CLOUDINARY URLS, NOT FILENAMES
        // =====================================================

        let gcashQrFile = null;
        let mayaQrFile = null;
        let dropoffImageFile = null;

        // GCash QR Code
        if (req.files?.["qr_code"]?.length) {
            const file = req.files["qr_code"][0];
            gcashQrFile = file.path;
        }

        // Maya QR Code
        if (req.files?.["maya_qr_code"]?.length) {
            const file = req.files["maya_qr_code"][0];
            mayaQrFile = file.path;
        }

        // In-Kind / Drop-Off Location Image
        if (req.files?.["location_image"]?.length) {
            const file = req.files["location_image"][0];
            dropoffImageFile = file.path;
        }
        // =====================================================
        // NORMALIZE PAYMENT VALUES
        // =====================================================

        const submittedGcashName =
            gcash_name &&
            String(gcash_name).trim()
                ? String(gcash_name).trim()
                : null;

        const phMobileRegex = /^09\d{9}$/;

        const rawGcashNumber =
            gcash_number ? String(gcash_number).replace(/\D/g, "") : "";

        if (rawGcashNumber && !phMobileRegex.test(rawGcashNumber)) {
            return res.status(400).json({
                success: false,
                message: "Invalid GCash number. It must be exactly 11 digits and start with 09 (e.g., 09123456789)."
            });
        }

        const submittedGcashNumber =
            rawGcashNumber ? rawGcashNumber : null;

        const submittedMayaName =
            maya_name &&
            String(maya_name).trim()
                ? String(maya_name).trim()
                : null;

        const rawMayaNumber =
            maya_number ? String(maya_number).replace(/\D/g, "") : "";

        if (rawMayaNumber && !phMobileRegex.test(rawMayaNumber)) {
            return res.status(400).json({
                success: false,
                message: "Invalid Maya number. It must be exactly 11 digits and start with 09 (e.g., 09123456789)."
            });
        }

        const submittedMayaNumber =
            rawMayaNumber ? rawMayaNumber : null;

        // =====================================================
        // NORMALIZE IN-KIND VALUES
        // =====================================================

        const submittedDropoffLocationName =
            dropoff_location_name !== undefined
            ? String(dropoff_location_name).trim()
            : undefined;

        const submittedDropoffAddress =
            dropoff_address !== undefined
            ? String(dropoff_address).trim()
            : undefined;

        const submittedDropoffHours =
            dropoff_hours !== undefined
            ? String(dropoff_hours).trim()
            : undefined;

        const submittedDropoffNotes =
            dropoff_notes !== undefined
            ? String(dropoff_notes).trim()
            : undefined;

        // =====================================================
        // PREPARE PAYMENT VALUES
        // =====================================================

        let finalGcashName =
            existing
                ? existing.gcash_name
                : null;

        let finalGcashNumber =
            existing
                ? existing.gcash_number
                : null;

        let finalGcashQr =
            existing
                ? existing.qr_code
                : null;

        let finalMayaName =
            existing
                ? existing.maya_name
                : null;

        let finalMayaNumber =
            existing
                ? existing.maya_number
                : null;

        let finalMayaQr =
            existing
                ? existing.maya_qr_code
                : null;

        // =====================================================
        // SAVE GCASH
        // =====================================================

        if (
            selectedPaymentMethod === "gcash"
        ) {

            if (
                submittedGcashName !== null
            ) {
                finalGcashName =
                    submittedGcashName;
            }

            if (
                submittedGcashNumber !== null
            ) {
                finalGcashNumber =
                    submittedGcashNumber;
            }

            if (gcashQrFile) {
                finalGcashQr =
                    gcashQrFile;
            }
        }

        // =====================================================
        // SAVE MAYA
        // =====================================================

        if (
            selectedPaymentMethod === "maya"
        ) {

            if (
                submittedMayaName !== null
            ) {
                finalMayaName =
                    submittedMayaName;
            }

            if (
                submittedMayaNumber !== null
            ) {
                finalMayaNumber =
                    submittedMayaNumber;
            }

            if (mayaQrFile) {
                finalMayaQr =
                    mayaQrFile;
            }
        }

        // =====================================================
        // REQUIRE COMPLETE DETAILS FOR THE ACTIVE PAYMENT METHOD
        // =====================================================

        const missingFields = [];

        if (selectedPaymentMethod === "gcash") {
            if (!finalGcashName) missingFields.push("GCash Account Name");
            if (!finalGcashNumber) missingFields.push("GCash Number");
            if (!finalGcashQr) missingFields.push("GCash QR Code Image");
        } else {
            if (!finalMayaName) missingFields.push("Maya Account Name");
            if (!finalMayaNumber) missingFields.push("Maya Number");
            if (!finalMayaQr) missingFields.push("Maya QR Code Image");
        }

        if (missingFields.length > 0) {
            return res.status(400).json({
                success: false,
                message: `Incomplete ${selectedPaymentMethod === "maya" ? "Maya" : "GCash"} details. Missing: ${missingFields.join(", ")}. All fields, including the QR code image, are required for your active payment method.`
            });
        }

        // =====================================================
        // INSERT / UPDATE PAYMENT DETAILS
        // =====================================================

        await pool.query(
            `
            INSERT INTO organization_payment_details
            (
                organization_id,

                gcash_name,
                gcash_number,
                qr_code,

                maya_name,
                maya_number,
                maya_qr_code,

                payment_method
            )

            VALUES
            (
                ?,
                ?,
                ?,
                ?,
                ?,
                ?,
                ?,
                ?
            )

            ON DUPLICATE KEY UPDATE

                gcash_name =
                    VALUES(gcash_name),

                gcash_number =
                    VALUES(gcash_number),

                qr_code =
                    VALUES(qr_code),

                maya_name =
                    VALUES(maya_name),

                maya_number =
                    VALUES(maya_number),

                maya_qr_code =
                    VALUES(maya_qr_code),

                payment_method =
                    VALUES(payment_method)
            `,
            [
                organization_id,

                finalGcashName,
                finalGcashNumber,
                finalGcashQr,

                finalMayaName,
                finalMayaNumber,
                finalMayaQr,

                selectedPaymentMethod
            ]
        );

        // =====================================================
        // PREPARE IN-KIND VALUES
        // =====================================================

        let finalDropoffLocationName =
            existingDropoff
                ? existingDropoff.dropoff_location_name
                : null;

        let finalDropoffAddress =
            existingDropoff
                ? existingDropoff.dropoff_address
                : null;

        let finalDropoffHours =
            existingDropoff
                ? existingDropoff.dropoff_hours
                : null;

        let finalDropoffNotes =
            existingDropoff
                ? existingDropoff.dropoff_notes
                : null;

        let finalDropoffImage =
            existingDropoff
                ? existingDropoff.dropoff_image
                : null;

        // =====================================================
        // UPDATE ONLY WHAT WAS SUBMITTED
        // =====================================================

        if (
            submittedDropoffLocationName !== undefined
        ) {
            finalDropoffLocationName =
                submittedDropoffLocationName;
        }

        if (
            submittedDropoffAddress !== undefined
        ) {
            finalDropoffAddress =
                submittedDropoffAddress;
        }

        if (
            submittedDropoffHours !== undefined
        ) {
            finalDropoffHours =
                submittedDropoffHours;
        }

        if (
            submittedDropoffNotes !== undefined
        ) {
            finalDropoffNotes =
                submittedDropoffNotes;
        }

        if (dropoffImageFile) {
            finalDropoffImage =
                dropoffImageFile;
        }


        const anyInkindProvided =
            !!finalDropoffLocationName ||
            !!finalDropoffAddress ||
            !!finalDropoffHours ||
            !!finalDropoffImage;

        if (active_tab === "inkind" && anyInkindProvided) {
            const missingInkind = [];
            if (!finalDropoffLocationName) missingInkind.push("Location Name");
            if (!finalDropoffAddress) missingInkind.push("Complete Address");
            if (!finalDropoffHours) missingInkind.push("Drop-Off Days & Hours");
            if (!finalDropoffImage) missingInkind.push("Drop-Off Location Photo");

            if (missingInkind.length > 0) {
                return res.status(400).json({
                    success: false,
                    message: `In-Kind Drop-Off setup is incomplete. Missing: ${missingInkind.join(", ")}.`
                });
            }
        }

        // =====================================================
        // SAVE IN-KIND / DROP-OFF DETAILS
        // =====================================================

        await pool.query(
            `
            INSERT INTO organization_dropoff_details
            (
                organization_id,
                dropoff_location_name,
                dropoff_address,
                dropoff_hours,
                dropoff_notes,
                dropoff_image
            )

            VALUES
            (
                ?,
                ?,
                ?,
                ?,
                ?,
                ?
            )

            ON DUPLICATE KEY UPDATE

                dropoff_location_name =
                    VALUES(dropoff_location_name),

                dropoff_address =
                    VALUES(dropoff_address),

                dropoff_hours =
                    VALUES(dropoff_hours),

                dropoff_notes =
                    VALUES(dropoff_notes),

                dropoff_image =
                    COALESCE(
                        VALUES(dropoff_image),
                        dropoff_image
                    ),

                updated_at =
                    CURRENT_TIMESTAMP
            `,
            [
                organization_id,
                finalDropoffLocationName,
                finalDropoffAddress,
                finalDropoffHours,
                finalDropoffNotes,
                finalDropoffImage
            ]
        );

        // =====================================================
        // SUCCESS
        // =====================================================

        return res.json({
            success: true,

            message:
                "Donation settings updated successfully!",

            payment_method:
                selectedPaymentMethod,

            data: {
                gcash_name:
                    finalGcashName,

                gcash_number:
                    finalGcashNumber,

                maya_name:
                    finalMayaName,

                maya_number:
                    finalMayaNumber,

                payment_method:
                    selectedPaymentMethod,

                dropoff_location_name:
                    finalDropoffLocationName,

                dropoff_address:
                    finalDropoffAddress,

                dropoff_hours:
                    finalDropoffHours,

                dropoff_notes:
                    finalDropoffNotes,

                dropoff_image:
                    finalDropoffImage
            }
        });

    } catch (err) {

        console.error(
            "Update Payment Info Error:",
            err
        );

        return res.status(500).json({
            success: false,

            message:
                "Server error: " +
                err.message
        });
    }
};
// ==========================================
// DONATION CONTROLLERS
// ==========================================

exports.getDonations = async (req, res) => {
    try {
        if (!req.session || !req.session.accountId) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized access."
            });
        }

        // 1. Get organization_id using session account ID
        const [org] = await pool.query(
            `SELECT organization_id FROM organizations WHERE account_id = ?`,
            [req.session.accountId]
        );

        if (!org.length) {
            return res.status(404).json({
                success: false,
                message: "Organization not found."
            });
        }

        const organization_id = org[0].organization_id;

        const [donations] = await pool.query(
            `
            SELECT 
                cash_donation_id,
                donor_name,
                donor_email,
                gcash_account_name,
                reference_number,
                amount,
                receipt_path,
                payment_method,
                status,
                created_at
            FROM cash_donations
            WHERE organization_id = ?
            ORDER BY created_at DESC
            `,
            [organization_id]
        );

        // 3. Calculate Total Approved Amount Metric
        const [totalMetric] = await pool.query(
            `
            SELECT COALESCE(SUM(amount), 0) AS total_amount 
            FROM cash_donations 
            WHERE organization_id = ? AND status = 'Approved'
            `,
            [organization_id]
        );

        res.json({
            success: true,
            totalDonations: totalMetric[0].total_amount,
            donations
        });

    } catch (err) {
        console.error("Get Donations Error:", err);
        res.status(500).json({
            success: false,
            message: "Unable to load donations list."
        });
    }
};

// ==========================================
// UPDATE DONATION STATUS & REASON
// ==========================================

exports.updateDonationStatus = async (req, res) => {
    try {
        if (!req.session || !req.session.accountId) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized access. Please log in again."
            });
        }

        const donationId = req.params.id;
        const { status, reason } = req.body;

        //  Fetch organization ID using the logged-in session account_id
        const [orgs] = await pool.query(
            `SELECT organization_id FROM organizations WHERE account_id = ?`,
            [req.session.accountId]
        );

        if (!orgs || orgs.length === 0) {
            console.error(`No organization linked to account_id: ${req.session.accountId}`);
            return res.status(404).json({
                success: false,
                message: "Organization not found for this account."
            });
        }

        const organizationId = orgs[0].organization_id;

        //  Perform the update on cash_donations
        const [result] = await pool.query(
            `
            UPDATE cash_donations
            SET status = ?, rejection_reason = ?
            WHERE cash_donation_id = ? AND organization_id = ?
            `,
            [status, reason || null, donationId, organizationId]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: "Donation record not found or does not belong to your organization."
            });
        }
        //  Fetch donor's account_id for notification
        const [[donorInfo]] = await pool.query(
            `SELECT adopter_id FROM cash_donations WHERE cash_donation_id = ?`,
            [donationId]
        );

        if (donorInfo) {
            await createNotification(
                donorInfo.account_id,
                "Donation Status Updated",
                `Your cash donation status is now "${status}".`,
                "donation_status",
                "/donation"
            );
        }
    
        await logActivity(req.session.accountId, "donation_status_updated", "cash_donation", donationId, `Status: ${status}`);

        return res.json({
            success: true,
            message: `Donation status updated to '${status}' successfully.`
        });

    } catch (err) {
        console.error("Update Donation Status Error:", err);
        return res.status(500).json({
            success: false,
            message: "Failed to update donation status: " + err.message
        });
    }
};

// ==========================================
// IN-KIND DONATION CONTROLLERS
// ==========================================

exports.addInKindDonation = async (req, res) => {
    try {
        if (!req.session || !req.session.accountId) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized access. Please log in."
            });
        }

        const { donor_name, donor_email, item_type, item_description, quantity, estimated_value } = req.body;

        //  Kunin ang organization_id gamit ang logged-in account
        const [org] = await pool.query(
            `SELECT organization_id FROM organizations WHERE account_id = ?`,
            [req.session.accountId]
        );

        if (!org.length) {
            return res.status(404).json({
                success: false,
                message: "Organization not found."
            });
        }

        const organization_id = org[0].organization_id;

        let proof_path = req.file ? req.file.path : null;

        const [result] = await pool.query(
            `
            INSERT INTO inkind_donations 
            (
                organization_id, 
                donor_name, 
                donor_email, 
                item_type, 
                item_description, 
                quantity, 
                estimated_value, 
                proof_path, 
                status
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Pending')
            `,
            [
                organization_id,
                donor_name,
                donor_email || null,
                item_type,
                item_description || null,
                quantity || 1,
                estimated_value || null,
                proof_path
            ]
        );

        res.json({
            success: true,
            message: "In-kind donation saved successfully!",
            donationId: result.insertId
        });

    } catch (err) {
        console.error("Add In-Kind Donation Error:", err);
        res.status(500).json({
            success: false,
            message: "An unexpected error occurred while saving: " + err.message
        });
    }
};
exports.getInKindDonations = async (req, res) => {
    try {
        if (!req.session || !req.session.accountId) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized access."
            });
        }

        const [org] = await pool.query(
            `SELECT organization_id FROM organizations WHERE account_id = ?`,
            [req.session.accountId]
        );

        if (!org.length) {
            return res.status(404).json({
                success: false,
                message: "Organization not found."
            });
        }

        const organization_id = org[0].organization_id;

        const [donations] = await pool.query(
            `
            SELECT * FROM inkind_donations
            WHERE organization_id = ?
            ORDER BY created_at DESC
            `,
            [organization_id]
        );

        const [countMetric] = await pool.query(
            `
            SELECT COUNT(*) AS total_inkind 
            FROM inkind_donations 
            WHERE organization_id = ? AND status = 'Approved'
            `,
            [organization_id]
        );

        res.json({
            success: true,
            totalInKind: countMetric[0].total_inkind,
            donations
        });

    } catch (err) {
        console.error("Get In-Kind Donations Error:", err);
        res.status(500).json({
            success: false,
            message: "Unable to load in-kind donations."
        });
    }
};
exports.updateInKindDonationStatus = async (req, res) => {
    try {
        if (!req.session || !req.session.accountId) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized access."
            });
        }

        const donationId = req.params.id;
        const body = req.body || {};
        const { status, reason } = body;

        if (!status) {
            return res.status(400).json({
                success: false,
                message: "Status is required."
            });
        }

        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: "Please upload a photo as proof that the item was received or used."
            });
        }

        const [org] = await pool.query(
            `SELECT organization_id FROM organizations WHERE account_id = ?`,
            [req.session.accountId]
        );

        if (!org.length) {
            return res.status(404).json({
                success: false,
                message: "Organization not found."
            });
        }

        const organization_id = org[0].organization_id;
        const proofImagePath = `/uploads/inkind-proof/${req.file.filename}`;

        console.log("💾 Saving org proof to proof_image_path:", proofImagePath);

        const [result] = await pool.query(
            `UPDATE inkind_donations
             SET status = ?, rejection_reason = ?, proof_image_path = ?
             WHERE inkind_donation_id = ? AND organization_id = ?`,
            [status, reason || null, proofImagePath, donationId, organization_id]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: "In-kind donation record not found or does not belong to your organization."
            });
        }

        const [[donorInfo]] = await pool.query(
            `SELECT adopter_id FROM inkind_donations WHERE inkind_donation_id = ?`,
            [donationId]
        );

        if (donorInfo && donorInfo.adopter_id) {
            const [[acct]] = await pool.query(
                `SELECT account_id FROM adopters WHERE adopter_id = ?`,
                [donorInfo.adopter_id]
            );

            if (acct && acct.account_id) {
                await createNotification(
                    acct.account_id,
                    "Donation Status Updated",
                    `Your in-kind donation status is now "${status}".`,
                    "donation_status",
                    "/donation"
                );
            }
        }

        await logActivity(
            req.session.accountId,
            "donation_status_updated",
            "inkind_donation",
            donationId,
            `Status: ${status}`
        );

        return res.json({
            success: true,
            message: `In-kind donation status updated to '${status}' successfully.`,
            proof_image_path: proofImagePath
        });

    } catch (err) {
        console.error("Update In-Kind Donation Status Error:", err);
        return res.status(500).json({
            success: false,
            message: "Failed to update in-kind donation status: " + err.message
        });
    }
};
// ==========================================
// DROPOFF DETAILS 
// ==========================================

exports.getDropoffInfo = async (req, res) => {
    try {
        if (!req.session || !req.session.accountId) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized access."
            });
        }

        const [org] = await pool.query(
            `SELECT organization_id FROM organizations WHERE account_id = ?`,
            [req.session.accountId]
        );

        if (!org.length) {
            return res.status(404).json({
                success: false,
                message: "Organization not found."
            });
        }

        const organization_id = org[0].organization_id;

        const [rows] = await pool.query(
            `SELECT * FROM organization_dropoff_details WHERE organization_id = ?`,
            [organization_id]
        );

        const dropoffData = rows[0] || {};

        if (dropoffData.dropoff_image && !dropoffData.dropoff_image.startsWith('/') && !dropoffData.dropoff_image.startsWith('http')) {
            dropoffData.dropoff_image = `/uploads/dropoff/${dropoffData.dropoff_image}`;
        }

        res.json({
            success: true,
            data: dropoffData
        });

    } catch (error) {
        console.error("Get Dropoff Error:", error);
        res.status(500).json({ success: false, message: "Failed to fetch dropoff details." });
    }
};

exports.updateDropoffInfo = async (req, res) => {
    try {
        if (!req.session || !req.session.accountId) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized access."
            });
        }

        const { dropoff_address, dropoff_hours, dropoff_notes } = req.body;

        const [org] = await pool.query(
            `SELECT organization_id FROM organizations WHERE account_id = ?`,
            [req.session.accountId]
        );

        if (!org.length) {
            return res.status(404).json({
                success: false,
                message: "Organization not found."
            });
        }

        const organization_id = org[0].organization_id;
        const dropoff_image = req.file ? req.file.filename : null;

        await pool.query(
            `
            INSERT INTO organization_dropoff_details 
            (organization_id, dropoff_address, dropoff_hours, dropoff_notes, dropoff_image)
            VALUES (?, ?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE
                dropoff_address = VALUES(dropoff_address),
                dropoff_hours = VALUES(dropoff_hours),
                dropoff_notes = VALUES(dropoff_notes),
                dropoff_image = COALESCE(VALUES(dropoff_image), dropoff_image)
            `,
            [
                organization_id,
                dropoff_address || null,
                dropoff_hours || null,
                dropoff_notes || null,
                dropoff_image
            ]
        );

        res.json({
            success: true,
            message: "Drop-off details updated successfully!"
        });

    } catch (error) {
        console.error("Update Dropoff Error:", error);
        res.status(500).json({ success: false, message: "Failed to update dropoff details." });
    }
};

// DASHBOARD STATS
exports.getDashboardStats = async (req, res) => {
    try {
        
        // CHECK LOGIN
        const accountId = req.session?.accountId;
        if (!accountId) {
            return res.status(401).json({ success: false, message: "Unauthorized." });
        }

        // GET LOGGED-IN ORGANIZATION
        const [org] = await pool.query(
            `SELECT organization_id FROM organizations WHERE account_id = ? LIMIT 1`,
            [accountId]
        );
        if (!org.length) {
            return res.status(404).json({ success: false, message: "Organization not found." });
        }
        const organizationId = org[0].organization_id;

        // TOTAL PETS
        const [[petStats]] = await pool.query(
            `SELECT COUNT(*) AS totalPets FROM animals WHERE organization_id = ?`,
            [organizationId]
        );

        // PENDING ADOPTIONS
        const [[pendingStats]] = await pool.query(
            `
            SELECT COUNT(*) AS pendingAdoptions
            FROM user_adoption_applications app
            INNER JOIN animals animal ON app.animal_id = animal.animal_id
            WHERE animal.organization_id = ? AND app.status IN ('Under Review', 'Interview Scheduled', 'Post-Interview Review')
            `,
            [organizationId]
        );

        // ADOPTED PETS
        const [[adoptedStats]] = await pool.query(
            `
            SELECT COUNT(*) AS adoptedPets
            FROM animals
            WHERE organization_id = ? AND adoption_status = 'Adopted'
            `,
            [organizationId]
        );

        // CASH DONATIONS
        const [[cash]] = await pool.query(
            `SELECT IFNULL(SUM(amount), 0) AS cashTotal FROM cash_donations WHERE organization_id = ? AND status = 'Approved'`,
            [organizationId]
        );

        // IN-KIND DONATIONS
        const [[inkind]] = await pool.query(
            `SELECT COUNT(*) AS inkindTotal FROM inkind_donations WHERE organization_id = ? AND status = 'Approved'`,
            [organizationId]
        );

        // SEND DASHBOARD DATA
        res.json({
            success: true,
            stats: {
                totalPets: Number(petStats.totalPets || 0),
                pendingAdoptions: Number(pendingStats.pendingAdoptions || 0),
                adoptedPets: Number(adoptedStats.adoptedPets || 0),
                cashDonations: Number(cash.cashTotal || 0),
                inkindDonations: Number(inkind.inkindTotal || 0)
            }
        });

    } catch (err) {
        console.error("Dashboard stats error:", err);
        res.status(500).json({
            success: false,
            message: err.message
        });
    }
};

// RECENT ADOPTION APPLICATIONS
exports.getRecentApplications = async (req, res) => {
    try {
        // CHECK LOGIN
        const accountId = req.session?.accountId;

        if (!accountId) {
            return res.status(401).json({ success: false, message: "Unauthorized." });
        }

        // GET LOGGED-IN ORGANIZATION
        const [org] = await pool.query(
            `SELECT organization_id FROM organizations WHERE account_id = ? LIMIT 1`,
            [accountId]
        );

        if (!org.length) {
            return res.status(404).json({ success: false, message: "Organization not found." });
        }

        const organizationId = org[0].organization_id;

        // GET RECENT APPLICATIONS
        const [applications] = await pool.query(
            `
            SELECT app.application_id, app.animal_id, app.adopter_id, app.applicant_snapshot, app.status, app.created_at, animal.name AS pet_name
            FROM user_adoption_applications app
            INNER JOIN animals animal ON app.animal_id = animal.animal_id
            WHERE animal.organization_id = ?
            ORDER BY app.created_at DESC
            LIMIT 4
            `,
            [organizationId]
        );

        // MAP FUNCTION: Parse JSON snapshot para mabasa ng Dashboard UI
        const formattedApplications = applications.map(app => {
            let snapshot = {};
            try {
                snapshot = typeof app.applicant_snapshot === 'string' 
                    ? JSON.parse(app.applicant_snapshot) 
                    : (app.applicant_snapshot || {});
            } catch (e) {
                console.error("JSON parse error:", e);
            }

            return {
                application_id: app.application_id,
                animal_id: app.animal_id,
                adopter_id: app.adopter_id,
                full_name: snapshot.full_name || 'N/A',
                email: snapshot.email || 'N/A',
                contact_number: snapshot.contact_number || 'N/A',
                status: app.status,
                created_at: app.created_at,
                pet_name: app.pet_name
            };
        });

        // ACTION REQUIRED
        const [[actionRequired]] = await pool.query(
            `
            SELECT COUNT(*) AS count
            FROM user_adoption_applications app
            INNER JOIN animals animal ON app.animal_id = animal.animal_id
            WHERE animal.organization_id = ? AND app.status IN ('Under Review', 'Interview Scheduled')
            `,
            [organizationId]
        );

        res.json({
            success: true,
            applications: formattedApplications,
            actionRequired: Number(actionRequired.count || 0)
        });

    } catch (err) {
        console.error("Recent applications error:", err);

        res.status(500).json({
            success: false,
            message: "Failed to load recent applications.",
            details: err.message
        });
    }
};
// =====================================================
// NEWLY ADDED PETS
// =====================================================
exports.getNewestPets = async (req, res) => {
    try {
        const [org] = await pool.query(
            `SELECT organization_id FROM organizations WHERE account_id = ?`,
            [req.session.accountId]
        );

        if (!org.length) {
            return res.json([]);
        }

        const organizationId = org[0].organization_id;

        const [pets] = await pool.query(
            `SELECT animal_id, name, species, age, image_path FROM animals WHERE organization_id = ? ORDER BY created_at DESC LIMIT 4`,
            [organizationId]
        );

        res.json(pets);

    } catch (err) {
        console.error(err);

        res.status(500).json({ error: "Failed to load newest pets." });
    }
};
// ORGANIZATION ANALYTICS
exports.getAnalyticsData = async (req, res) => {
    try {
        // =====================================================
        // CHECK LOGIN
        // =====================================================
        const accountId = req.session?.accountId;

        if (!accountId) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized."
            });
        }

        // =====================================================
        // GET LOGGED-IN ORGANIZATION
        // =====================================================
        const [orgRows] = await pool.query(
            `
            SELECT
                organization_id,
                organization_name
            FROM organizations
            WHERE account_id = ?
            LIMIT 1
            `,
            [accountId]
        );

        if (!orgRows.length) {
            return res.status(404).json({
                success: false,
                message: "Organization not found."
            });
        }

        const organizationId = orgRows[0].organization_id;
        const organizationName = orgRows[0].organization_name;

        // =====================================================
        // GET FILTER VALUES FIRST
        // =====================================================
        const period = ["day", "month", "year"].includes(req.query.period)
            ? req.query.period
            : "month";

        const requestedDate = req.query.date;

        // =====================================================
        // CREATE DATE RANGE
        // =====================================================
        let startDate;
        let endDate;
        let displayDate;

        if (period === "day") {
            const dateValue = requestedDate || new Date().toISOString().slice(0, 10);

            startDate = `${dateValue} 00:00:00`;

            const [year, month, day] = dateValue.split("-").map(Number);
            const nextDay = new Date(year, month - 1, day + 1);

            endDate =
                `${nextDay.getFullYear()}-` +
                `${String(nextDay.getMonth() + 1).padStart(2, "0")}-` +
                `${String(nextDay.getDate()).padStart(2, "0")} 00:00:00`;

            displayDate = dateValue;

        } else if (period === "year") {
            const year = String(
                requestedDate || new Date().getFullYear()
            ).substring(0, 4);

            startDate = `${year}-01-01 00:00:00`;
            endDate = `${Number(year) + 1}-01-01 00:00:00`;

            displayDate = year;

        } else {
            const monthValue =
                requestedDate ||
                new Date().toISOString().slice(0, 7);

            const [year, month] = monthValue
                .substring(0, 7)
                .split("-")
                .map(Number);

            startDate =
                `${year}-${String(month).padStart(2, "0")}-01 00:00:00`;

            const nextMonth = new Date(year, month, 1);

            endDate =
                `${nextMonth.getFullYear()}-` +
                `${String(nextMonth.getMonth() + 1).padStart(2, "0")}-` +
                `01 00:00:00`;

            displayDate =
                `${year}-${String(month).padStart(2, "0")}`;
        }

        // =====================================================
        // PET SUMMARY (CURRENT STATUS FROM animals TABLE)
        // Based on animals.adoption_status
        // =====================================================
        const [[petSummary]] = await pool.query(
            `
            SELECT
                COUNT(*) AS totalPets,

                SUM(
                    CASE
                        WHEN adoption_status = 'Available'
                        THEN 1 ELSE 0
                    END
                ) AS availablePets,

                SUM(
                    CASE
                        WHEN adoption_status = 'Adopted'
                        THEN 1 ELSE 0
                    END
                ) AS adoptedPets,

                SUM(
                    CASE
                        WHEN adoption_status = 'Archived'
                        THEN 1 ELSE 0
                    END
                ) AS archivedPets

            FROM animals
            WHERE organization_id = ?
            `,
            [organizationId]
        );

        // =====================================================
        // ⭐ PENDING ADOPTIONS
        // Based on ACTIVE applications (same as Dashboard)
        // This ensures Analytics matches Dashboard count
        // =====================================================
        const [[pendingApps]] = await pool.query(
            `
            SELECT COUNT(*) AS pendingAdoptions
            FROM user_adoption_applications app
            INNER JOIN animals animal ON app.animal_id = animal.animal_id
            WHERE animal.organization_id = ?
              AND app.status IN ('Under Review', 'Interview Scheduled')
            `,
            [organizationId]
        );

        petSummary.pendingPets = pendingApps.pendingAdoptions;

        // =====================================================
        // AVAILABLE PETS BY SPECIES
        // =====================================================
        const [availablePetsBySpecies] = await pool.query(
            `
            SELECT
                species,
                COUNT(*) AS total
            FROM animals
            WHERE organization_id = ?
              AND adoption_status = 'Available'
            GROUP BY species
            ORDER BY species
            `,
            [organizationId]
        );

        // =====================================================
        // APPROVED ADOPTIONS
        // =====================================================
        let adoptionGroupFormat;

        if (period === "day") {
            adoptionGroupFormat = "%H:00";
        } else if (period === "year") {
            adoptionGroupFormat = "%Y-%m";
        } else {
            adoptionGroupFormat = "%Y-%m-%d";
        }

        const [adoptionChart] = await pool.query(
            `
            SELECT
                DATE_FORMAT(app.created_at, ?) AS label,
                COUNT(*) AS total
            FROM user_adoption_applications app

            INNER JOIN animals animal
                ON app.animal_id = animal.animal_id

            WHERE animal.organization_id = ?
              AND app.status = 'Approved'
              AND app.created_at >= ?
              AND app.created_at < ?

            GROUP BY label
            ORDER BY MIN(app.created_at)
            `,
            [
                adoptionGroupFormat,
                organizationId,
                startDate,
                endDate
            ]
        );

        // =====================================================
        // CASH DONATIONS
        // =====================================================
        let cashGroupFormat;

        if (period === "day") {
            cashGroupFormat = "%H:00";
        } else if (period === "year") {
            cashGroupFormat = "%Y-%m";
        } else {
            cashGroupFormat = "%Y-%m-%d";
        }

        const [[cashSummary]] = await pool.query(
            `
            SELECT
                COUNT(*) AS donationCount,
                COALESCE(SUM(amount), 0) AS totalAmount
            FROM cash_donations
            WHERE organization_id = ?
              AND status = 'Approved'
              AND created_at >= ?
              AND created_at < ?
            `,
            [
                organizationId,
                startDate,
                endDate
            ]
        );

        const [cashChart] = await pool.query(
            `
            SELECT
                DATE_FORMAT(created_at, ?) AS label,
                COALESCE(SUM(amount), 0) AS total
            FROM cash_donations
            WHERE organization_id = ?
              AND status = 'Approved'
              AND created_at >= ?
              AND created_at < ?
            GROUP BY label
            ORDER BY MIN(created_at)
            `,
            [
                cashGroupFormat,
                organizationId,
                startDate,
                endDate
            ]
        );

        // =====================================================
        // IN-KIND DONATIONS
        // =====================================================
        const [[inKindSummary]] = await pool.query(
            `
            SELECT
                COUNT(*) AS donationRecords,
                COALESCE(SUM(quantity), 0) AS totalQuantity
            FROM inkind_donations
            WHERE organization_id = ?
              AND status = 'Approved'
              AND created_at >= ?
              AND created_at < ?
            `,
            [
                organizationId,
                startDate,
                endDate
            ]
        );

        const [inKindChart] = await pool.query(
            `
            SELECT
                DATE_FORMAT(created_at, ?) AS label,
                COALESCE(SUM(quantity), 0) AS quantity
            FROM inkind_donations
            WHERE organization_id = ?
              AND status = 'Approved'
              AND created_at >= ?
              AND created_at < ?
            GROUP BY label
            ORDER BY MIN(created_at)
            `,
            [
                cashGroupFormat,
                organizationId,
                startDate,
                endDate
            ]
        );

        // =====================================================
        // IN-KIND BY ITEM
        // =====================================================
        const [inKindItems] = await pool.query(
            `
            SELECT
                item_name AS label,
                SUM(quantity) AS quantity
            FROM inkind_donations
            WHERE organization_id = ?
              AND status = 'Approved'
              AND created_at >= ?
              AND created_at < ?
            GROUP BY item_name
            ORDER BY quantity DESC
            `,
            [
                organizationId,
                startDate,
                endDate
            ]
        );

        // =====================================================
        // FORMAT RESPONSE
        // =====================================================
        res.json({
            success: true,
            organization: {
                id: organizationId,
                name: organizationName
            },

            period: period,
            date: displayDate,
            range: {
                start: startDate,
                end: endDate
            },

            pets: {
                total: Number(petSummary.totalPets || 0),
                available: Number(petSummary.availablePets || 0),
                pending: Number(petSummary.pendingPets || 0),   // ⭐ From applications
                adopted: Number(petSummary.adoptedPets || 0),
                archived: Number(petSummary.archivedPets || 0)
            },
            availableBySpecies: availablePetsBySpecies.map(row => ({
                species: row.species,
                total: Number(row.total || 0)
            })),
            adoptions: {
                total: adoptionChart.reduce(
                    (sum, row) => sum + Number(row.total || 0),
                    0
                ),
                chart: adoptionChart.map(row => ({
                    label: row.label,
                    total: Number(row.total || 0)
                }))
            },
            cash: {
                total: Number(cashSummary.totalAmount || 0),
                count: Number(cashSummary.donationCount || 0),
                chart: cashChart.map(row => ({
                    label: row.label,
                    total: Number(row.total || 0)
                }))
            },
            inKind: {
                totalQuantity: Number(inKindSummary.totalQuantity || 0),
                records: Number(inKindSummary.donationRecords || 0),
                chart: inKindChart.map(row => ({
                    label: row.label,
                    quantity: Number(row.quantity || 0)
                })),
                items: inKindItems.map(row => ({
                    label: row.label,
                    quantity: Number(row.quantity || 0)
                }))
            }
        });

    } catch (err) {
        console.error("Analytics error:", err);

        res.status(500).json({
            success: false,
            message: "Failed to load analytics.",
            details: err.message
        });
    }
};

// ==========================================
// ARCHIVE / UNARCHIVE PET CONTROLLER
// ==========================================
exports.archivePet = async (req, res) => {
    try {
        const id = req.params.id;
        const { status, prevStatus} = req.body; 

        //  Check organization ownership
        const [org] = await pool.query(
            `SELECT organization_id FROM organizations WHERE account_id = ?`,
            [req.session.accountId]
        );

        if (!org.length) {
            return res.status(403).json({
                success: false,
                message: "Organization not found."
            });
        }

        const organizationId = org[0].organization_id;

        // Prevent archiving if the pet has a scheduled interview
         if (status === 'Archived') {
            const [scheduledInterview] = await pool.query(
                `SELECT app.application_id
                FROM user_adoption_applications app
                INNER JOIN application_interviews i
                    ON app.application_id = i.application_id
                WHERE app.animal_id = ?
                AND app.status = 'Interview Scheduled'
                AND i.interview_date IS NOT NULL
                AND i.interview_time IS NOT NULL
                LIMIT 1`,
                [id]
            );

            if (scheduledInterview.length > 0) {
                return res.status(409).json({
                    success: false,
                    message: "Cannot archive this pet because it has a scheduled interview. Please complete or cancel the scheduled interview first."
                });
            }
        }
        
        if (status === 'Archived') {
            await pool.query(
                `UPDATE animals SET adoption_status = 'Archived' WHERE animal_id = ? AND organization_id = ?`,
                [id, organizationId]
            );

            await logActivity(req.session.accountId, "pet_archived", "pet", id);

            return res.json({
                success: true,
                message: "Pet has been archived successfully."
            });
        } else {
            const [applications] = await pool.query(
                `SELECT status FROM user_adoption_applications 
                 WHERE animal_id = ? 
                 ORDER BY application_id DESC LIMIT 1`,
                [id]
            );

            let restoredStatus = prevStatus || 'Available';

            if (!prevStatus || prevStatus === 'Archived') {
                const [applications] = await pool.query(
                    `SELECT status FROM user_adoption_applications 
                     WHERE animal_id = ? 
                     ORDER BY application_id DESC LIMIT 1`,
                    [id]
                );

                if (applications.length > 0) {
                    const appStatus = (applications[0].status || '').toLowerCase();

                    if (appStatus.includes('review') || appStatus.includes('interview') || appStatus.includes('scheduled')) {
                        restoredStatus = 'Pending';
                    } else if (appStatus.includes('approved')) {
                        restoredStatus = 'Adopted';
                    }
                }
            }

            await pool.query(
                `UPDATE animals SET adoption_status = ? WHERE animal_id = ? AND organization_id = ?`,
                [restoredStatus, id, organizationId]
            );

            return res.json({
                success: true,
                message: `Pet successfully restored with status: ${restoredStatus}.`
            });
        }

    } catch (err) {
        console.error("ARCHIVE PET ERROR:", err);
        res.status(500).json({
            success: false,
            message: err.message
        });
    }
};

// ==========================================
// GET APPLICATION ID BY ANIMAL ID
// ==========================================
exports.getApplicationByAnimalId = async (req, res) => {
    try {
        const animalId = req.params.animalId;
        const accountId = req.session?.accountId;

        if (!accountId) {
            return res.status(401).json({ success: false, message: "Unauthorized." });
        }

        // Kunin ang organization_id
        const [org] = await pool.query(
            `SELECT organization_id FROM organizations WHERE account_id = ?`,
            [accountId]
        );

        if (!org.length) {
            return res.status(404).json({ success: false, message: "Organization not found." });
        }

        const organizationId = org[0].organization_id;

        // Kunin ang approved application ng animal na ito
        const [rows] = await pool.query(
            `
            SELECT app.application_id
            FROM user_adoption_applications app
            INNER JOIN animals a ON app.animal_id = a.animal_id
            WHERE app.animal_id = ? AND a.organization_id = ?
            ORDER BY 
            CASE
                WHEN app.status = 'Approved' THEN 0
                ELSE 1
            END,
            app.application_id DESC
            LIMIT 1
            `,
            [animalId, organizationId]
        );

        if (!rows.length) {
            return res.status(404).json({
                success: false,
                message: "No adoption application found for this pet."
            });
        }

        res.json({
            success: true,
            application_id: rows[0].application_id
        });

    } catch (error) {
        console.error("Get Application By Animal Error:", error);
        res.status(500).json({ success: false, message: "Server error." });
    }
};
exports.getKamustahanUpdates = async (req, res) => {
    try {
        const [org] = await pool.query(
            `SELECT organization_id, organization_name FROM organizations WHERE account_id = ?`,
            [req.session.accountId]
        );

        if (!org.length) {
            return res.status(404).json({ success: false, message: "Organization not found." });
        }

        const organization_id = org[0].organization_id;
        const organization_name = org[0].organization_name; 

        const [updates] = await pool.query(
            `
            SELECT 
                k.update_id,
                k.animal_id,  
                k.status AS update_status,
                k.scheduled_date,
                DATE_FORMAT(k.scheduled_date, '%b %d, %Y') AS formatted_scheduled_date,
                DATE_FORMAT(k.update_date, '%b %d, %Y') AS formatted_date,
                k.is_archived,
                k.update_text,
                k.photos AS update_photos,
                k.health_checklist,
                k.behavior_checklist,
                k.vet_visit,
                k.vet_visit_date,
                k.vet_diagnosis,
                k.concerns,
                k.consultation_status,
                k.org_response,
                k.org_responded_at,
                k.org_verdict,
                k.org_evaluation_checklist,
                k.follow_up_date,
                p.name AS pet_name,
                p.species,
                p.image_path AS pet_image,
                p.adoption_status AS adoption_status,
                (SELECT COUNT(*) FROM pet_return_requests r
                    WHERE r.kamustahan_update_id = k.update_id
                    AND r.organization_id = k.organization_id
                    AND r.status IN (
                        'Pending',
                        'Awaiting Adopter Response',
                        'Approved',
                        'Returned'
                    )
                ) > 0 AS has_active_return_request,
                (SELECT r.status 
                    FROM pet_return_requests r
                    WHERE r.kamustahan_update_id = k.update_id
                    AND r.organization_id = k.organization_id
                    ORDER BY r.created_at DESC
                    LIMIT 1
                ) AS return_request_status,
                
                (SELECT r.adopter_response
                    FROM pet_return_requests r
                    WHERE r.kamustahan_update_id = k.update_id
                    AND r.organization_id = k.organization_id
                    ORDER BY r.created_at DESC
                    LIMIT 1
                ) AS adopter_response,

                (SELECT DATE_FORMAT(r.adopter_responded_at, '%b %d, %Y %h:%i %p')
                    FROM pet_return_requests r
                    WHERE r.kamustahan_update_id = k.update_id
                    AND r.organization_id = k.organization_id
                    ORDER BY r.created_at DESC
                    LIMIT 1
                ) AS adopter_responded_at,
                CONCAT(a.first_name, ' ', a.last_name) AS adopter_name,
                acc.email AS adopter_email
            FROM kamustahan_updates k
            JOIN animals p ON k.animal_id = p.animal_id
            JOIN adopters a ON k.adopter_id = a.adopter_id
            LEFT JOIN accounts acc ON a.account_id = acc.account_id
            WHERE k.organization_id = ?
            ORDER BY k.created_at DESC
            `,
            [organization_id]
        );

        res.json({ success: true, updates, organization_name });
    } catch (err) {
        console.error("Get Kamustahan Updates Error:", err);
        res.status(500).json({ success: false, message: err.message });
    }
};


exports.submitOrganizationPetReturnRequest = async (req, res) => {
    const accountId = req.session?.accountId;
    const updateId = Number(req.body?.update_id);
    const reason = typeof req.body?.return_reason === "string"
        ? req.body.return_reason.trim()
        : "";

    if (!accountId) {
        return res.status(401).json({
            success: false,
            message: "Unauthorized."
        });
    }

    if (!req.file) {
        return res.status(400).json({
            success: false,
            message: "Please upload supporting proof."
        });
    }

    if (!Number.isSafeInteger(updateId) || updateId <= 0) {
        return res.status(400).json({
            success: false,
            message: "Invalid Kamustahan update."
        });
    }

    if (!reason || reason.length > 2000) {
        return res.status(400).json({
            success: false,
            message: "Please provide a return reason of up to 2000 characters."
        });
    }

    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        const [orgRows] = await connection.query(
            `SELECT organization_id
             FROM organizations
             WHERE account_id = ?
             LIMIT 1`,
            [accountId]
        );

        if (!orgRows.length) {
            await connection.rollback();
            return res.status(404).json({
                success: false,
                message: "Organization not found."
            });
        }

        const organizationId = orgRows[0].organization_id;

        const [rows] = await connection.query(
            `SELECT
                k.update_id,
                k.animal_id,
                k.adopter_id,
                k.organization_id,
                k.update_date,
                k.is_archived,
                ua.application_id,
                ua.status AS application_status,
                a.adoption_status,
                ad.account_id AS adopter_account_id
             FROM kamustahan_updates k
             JOIN user_adoption_applications ua
                ON ua.animal_id = k.animal_id
                AND ua.adopter_id = k.adopter_id
                AND ua.organization_id = k.organization_id
             JOIN animals a
                ON a.animal_id = k.animal_id
             JOIN adopters ad
                ON ad.adopter_id = k.adopter_id
             WHERE k.update_id = ?
               AND k.organization_id = ?
               AND k.is_archived = 0
               AND k.update_date IS NOT NULL
             ORDER BY ua.application_id DESC
             LIMIT 1
             FOR UPDATE`,
            [updateId, organizationId]
        );

        if (!rows.length) {
            await connection.rollback();
            return res.status(404).json({
                success: false,
                message: "Kamustahan update or matching adoption application not found."
            });
        }

        const record = rows[0];

        if (!["Approved", "Received"].includes(record.application_status)) {
            await connection.rollback();
            return res.status(400).json({
                success: false,
                message: "Only approved or received adoptions can have a return request."
            });
        }

        if (record.adoption_status !== "Adopted") {
            await connection.rollback();
            return res.status(400).json({
                success: false,
                message: "This pet is not currently marked as Adopted."
            });
        }

        const [existing] = await connection.query(
            `SELECT return_request_id, status
             FROM pet_return_requests
             WHERE application_id = ?
             FOR UPDATE`,
            [record.application_id]
        );

        const existingRequest = existing[0] || null;

        if (
            existingRequest &&
            ["Pending", "Awaiting Adopter Response", "Approved", "Returned"].includes(existingRequest.status)
        ) {
            await connection.rollback();
            return res.status(409).json({
                success: false,
                message: "A return request is already pending, approved, or completed."
            });
        }

        if (existingRequest && existingRequest.status !== "Rejected") {
            await connection.rollback();
            return res.status(409).json({
                success: false,
                message: "This return request cannot be resubmitted."
            });
        }

        // Upload the organization's supporting proof to Cloudinary.
        const organizationSupportingProof = await uploadToCloudinary(
            req.file,
            "pawpon/pet-proof"
        );

        if (!organizationSupportingProof) {
            throw new Error("Supporting proof upload failed.");
        }

        if (existingRequest) {
            // Archive the previous rejected request, including its proof.
            const [archiveResult] = await connection.query(
                `INSERT INTO pet_return_history (
                    return_request_id,
                    application_id,
                    adopter_id,
                    animal_id,
                    organization_id,
                    return_reason,
                    status,
                    request_initiator,
                    kamustahan_update_id,
                    organization_response,
                    created_at,
                    updated_at,
                    adopter_return_photo,
                    organization_received_photo,
                    org_reject_proof,
                    organization_supporting_proof
                )
                SELECT
                    return_request_id,
                    application_id,
                    adopter_id,
                    animal_id,
                    organization_id,
                    return_reason,
                    status,
                    request_initiator,
                    kamustahan_update_id,
                    organization_response,
                    created_at,
                    updated_at,
                    adopter_return_photo,
                    organization_received_photo,
                    org_reject_proof,
                    organization_supporting_proof
                FROM pet_return_requests
                WHERE return_request_id = ?
                  AND application_id = ?
                  AND status = 'Rejected'`,
                [
                    existingRequest.return_request_id,
                    record.application_id
                ]
            );

            if (archiveResult.affectedRows !== 1) {
                throw new Error("Failed to archive the previous return request.");
            }

            // Reuse the existing request ID with the new proof.
            const [updateResult] = await connection.query(
                `UPDATE pet_return_requests
                 SET
                    return_reason = ?,
                    adopter_return_photo = NULL,
                    status = 'Awaiting Adopter Response',
                    request_initiator = 'Organization',
                    kamustahan_update_id = ?,
                    organization_response = NULL,
                    org_reject_proof = NULL,
                    organization_supporting_proof = ?,
                    organization_received_photo = NULL,
                    created_at = NOW(),
                    updated_at = NOW()
                 WHERE return_request_id = ?
                   AND application_id = ?
                   AND status = 'Rejected'`,
                [
                    reason,
                    updateId,
                    organizationSupportingProof,
                    existingRequest.return_request_id,
                    record.application_id
                ]
            );

            if (updateResult.affectedRows !== 1) {
                throw new Error("Failed to update the previous return request.");
            }

        } else {
            // Create a new organization-initiated request.
            await connection.query(
                `INSERT INTO pet_return_requests (
                    application_id,
                    adopter_id,
                    animal_id,
                    organization_id,
                    return_reason,
                    adopter_return_photo,
                    status,
                    request_initiator,
                    kamustahan_update_id,
                    organization_supporting_proof
                )
                VALUES (?, ?, ?, ?, ?, NULL, 'Awaiting Adopter Response', 'Organization', ?, ?)`,
                [
                    record.application_id,
                    record.adopter_id,
                    record.animal_id,
                    organizationId,
                    reason,
                    updateId,
                    organizationSupportingProof
                ]
            );
        }

        await connection.commit();

        // Notify the adopter.
        if (record.adopter_account_id) {
            try {
                await createNotification(
                    record.adopter_account_id,
                    "Pet Return Request",
                    "Your organization has submitted a pet return request. Please review the reason and supporting proof in your applications.",
                    "pet_return_request",
                    "/user/applications"
                );
            } catch (notificationError) {
                console.error("Pet Return Notification Error:", notificationError);
            }
        }

        return res.status(existingRequest ? 200 : 201).json({
            success: true,
            message: "Organization pet return request submitted successfully. The pet will remain Adopted while the request is pending."
        });

    } catch (error) {
        await connection.rollback();

        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                success: false,
                message: "A return request already exists for this adoption."
            });
        }

        console.error("Submit Organization Pet Return Request Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to submit organization pet return request."
        });

    } finally {
        connection.release();
    }
};

exports.schedulePetUpdate = async (req, res) => {
    try {
        // ==========================================
        // VALIDATE INPUT
        // ==========================================
        const { update_id, scheduled_date } = req.body;

        if (!update_id || !scheduled_date) {
            return res.status(400).json({
                success: false,
                message: "Update ID and scheduled deadline date are required."
            });
        }

        const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
        if (!dateRegex.test(String(scheduled_date).trim())) {
            return res.status(400).json({
                success: false,
                message: "Invalid date format. Please use YYYY-MM-DD."
            });
        }

        const parsedDate = new Date(`${scheduled_date}T00:00:00`);
        if (isNaN(parsedDate.getTime())) {
            return res.status(400).json({
                success: false,
                message: "Invalid scheduled deadline date."
            });
        }

        const today = new Date();
        today.setHours(0, 0, 0, 0);
        if (parsedDate < today) {
            return res.status(400).json({
                success: false,
                message: "The deadline cannot be a past date."
            });
        }

        // ==========================================
        // VERIFY ORGANIZATION OWNERSHIP
        // ==========================================
        const [org] = await pool.query(
            `SELECT organization_id FROM organizations WHERE account_id = ?`,
            [req.session.accountId]
        );

        if (!org.length) {
            return res.status(403).json({
                success: false,
                message: "Organization not found."
            });
        }

        const organizationId = org[0].organization_id;
        //check if pet is still adopted
      const [petCheck] = await pool.query(
            `SELECT k.update_id, a.adoption_status
             FROM kamustahan_updates k
             INNER JOIN animals a ON k.animal_id = a.animal_id
             WHERE k.update_id = ? AND k.organization_id = ?
             LIMIT 1`,
            [update_id, organizationId]
        );

        if (!petCheck.length) {
            return res.status(404).json({ success: false, message: "Update record not found." });
        }

        const petAdoptionStatus = String(petCheck[0].adoption_status || '').toLowerCase();
        if (petAdoptionStatus !== 'adopted') {
            return res.status(400).json({
                success: false,
                message: "Cannot schedule an update. This pet is no longer adopted."
            });
        }
        const [[currentUpdate]] = await pool.query(
            `SELECT animal_id, adopter_id, status FROM kamustahan_updates WHERE update_id = ? AND organization_id = ?`,
            [update_id, organizationId]
        );

        if (!currentUpdate) {
            return res.status(404).json({
                success: false,
                message: "Update record not found or does not belong to your organization."
            });
        }

  
        const [[existingPending]] = await pool.query(
            `SELECT update_id FROM kamustahan_updates 
             WHERE animal_id = ? AND adopter_id = ? AND organization_id = ? AND status = 'For Update'`,
            [currentUpdate.animal_id, currentUpdate.adopter_id, organizationId]
        );

        if (existingPending) {
            // Kung may nakabinbin na (For Update), i-update lang ang deadline date niya
            await pool.query(
                `UPDATE kamustahan_updates SET scheduled_date = ? WHERE update_id = ?`,
                [scheduled_date, existingPending.update_id]
            );
            return res.json({
                success: true,
                message: `Deadline for the pending update has been changed to ${scheduled_date}.`
            });
        } else {

            await pool.query(
                `INSERT INTO kamustahan_updates 
                 (organization_id, animal_id, adopter_id, scheduled_date, status, created_at) 
                 VALUES (?, ?, ?, ?, 'For Update', NOW())`,
                [organizationId, currentUpdate.animal_id, currentUpdate.adopter_id, scheduled_date]
            );

            return res.json({
                success: true,
                message: `New schedule created for ${scheduled_date}. The previous update is safely saved in history.`
            });
        }

    } catch (err) {
        console.error("Schedule Pet Update Error:", err);
        return res.status(500).json({
            success: false,
            message: err.message
        });
    }
};
exports.archiveKamustahanUpdate = async (req, res) => {
    try {
        const { update_id } = req.body;

        const [updateCheck] = await pool.query(
            `SELECT * FROM kamustahan_updates WHERE update_id = ?`,
            [update_id]
        );

        if (!updateCheck.length) {
            return res.status(404).json({ success: false, message: "Update record not found." });
        }

        const currentUpdate = updateCheck[0];

        if (currentUpdate.status === 'For Update' || !currentUpdate.update_date) {
            return res.status(400).json({ 
                success: false, 
                message: "Hindi maaring i-archive ang update hangga't hindi pa ito nai-update ng adopter." 
            });
        }

        await pool.query(
            `UPDATE kamustahan_updates 
             SET is_archived = 1, status = 'Archived' 
             WHERE update_id = ?`,
            [update_id]
        );

        res.json({ success: true, message: "Matagumpay na na-archive ang update." });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};
exports.submitKamustahanUpdate = async (req, res) => {
    try {
        const { update_id, update_text } = req.body;
        let { photos } = req.body;

        // ==========================================
        // 1. VALIDATE INPUT
        // ==========================================
        if (!update_id) {
            return res.status(400).json({
                success: false,
                message: "Update ID is required."
            });
        }

        if (!update_text || !String(update_text).trim()) {
            return res.status(400).json({
                success: false,
                message: "Update text is required."
            });
        }

        if (photos != null) {
            if (Array.isArray(photos)) {
                photos = JSON.stringify(photos);
            } else if (typeof photos !== 'string') {
                return res.status(400).json({
                    success: false,
                    message: "Photos must be a string or an array."
                });
            }
        }

        // ==========================================
        // 2. FETCH THE RECORD
        // ==========================================
        const [updateRecords] = await pool.query(
            `SELECT update_id, adopter_id, scheduled_date, status, update_date
             FROM kamustahan_updates
             WHERE update_id = ?`,
            [update_id]
        );

        if (!updateRecords.length) {
            return res.status(404).json({
                success: false,
                message: "Update record not found."
            });
        }

        const record = updateRecords[0];

        // ==========================================
        // 3. VERIFY OWNERSHIP (kung may adopter session)
        // ==========================================
        if (req.session?.accountId) {
            const [[owner]] = await pool.query(
                `SELECT 1 AS ok
                 FROM adopters
                 WHERE adopter_id = ? AND account_id = ?`,
                [record.adopter_id, req.session.accountId]
            );
            if (!owner) {
                return res.status(403).json({
                    success: false,
                    message: "You are not authorized to submit this update."
                });
            }
        }

        // ==========================================
        // 4. GUARD AGAINST DOUBLE SUBMISSION
        // ==========================================
        if (record.status !== 'For Update') {
            return res.status(409).json({
                success: false,
                message: "This update has already been submitted or is no longer pending."
            });
        }

        if (record.update_date) {
            return res.status(409).json({
                success: false,
                message: "This update has already been submitted."
            });
        }

        if (!record.scheduled_date) {
            return res.status(409).json({
                success: false,
                message: "This record has no scheduled date and cannot be submitted."
            });
        }

        // ==========================================
        // 5. ENFORCE 7-DAY LIMIT (zeroed timestamps)
        // ==========================================
        const scheduledDate = new Date(record.scheduled_date);
        scheduledDate.setHours(0, 0, 0, 0);

        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const dayLimit = 7;
        const diffDays = Math.floor((today - scheduledDate) / (1000 * 60 * 60 * 24));

        if (diffDays > dayLimit) {
            return res.status(400).json({
                success: false,
                message: `The ${dayLimit}-day limit to submit this update has already passed.`
            });
        }

        // ==========================================
        // 6. SAVE THE SUBMISSION
        // ==========================================
        const [result] = await pool.query(
            `UPDATE kamustahan_updates
             SET update_date         = CURDATE(),
                 update_text         = ?,
                 photos              = COALESCE(?, photos),
                 status              = 'Pending',
                 consultation_status = 'awaiting_org'
             WHERE update_id = ?
               AND status = 'For Update'
               AND update_date IS NULL`,
            [String(update_text).trim(), photos ?? null, update_id]
        );

        if (result.affectedRows === 0) {
            return res.status(409).json({
                success: false,
                message: "Submission failed. The record may have already been submitted."
            });
        }

        return res.json({
            success: true,
            message: "Update successfully submitted!",
            update_id
        });

    } catch (err) {
        console.error("Submit Kamustahan Update Error:", err);
        return res.status(500).json({
            success: false,
            message: err.message
        });
    }
};

// GET: View return requests for the logged-in organization
exports.getPetReturnRequests = async (req, res) => {
    const accountId = req.session?.accountId;

    if (!accountId) {
        return res.status(401).json({
            success: false,
            message: "Unauthorized."
        });
    }

    try {
        const [orgRows] = await pool.query(
            `SELECT organization_id
             FROM organizations
             WHERE account_id = ?
             LIMIT 1`,
            [accountId]
        );

        if (!orgRows.length) {
            return res.status(404).json({
                success: false,
                message: "Organization not found."
            });
        }

        const organizationId = orgRows[0].organization_id;

        const [requests] = await pool.query(
            `SELECT
                r.return_request_id,
                r.application_id,
                r.adopter_id,
                r.animal_id,
                r.return_reason,
                r.request_initiator,
                r.kamustahan_update_id,
                r.adopter_response,
                r.adopter_responded_at,
                r.status,
                r.organization_response,
                r.org_reject_proof,
                r.organization_supporting_proof,
                r.adopter_return_photo,
                r.organization_received_photo,
                r.created_at,
                r.updated_at,
                app.status AS application_status,

                CASE
                    WHEN r.return_request_id = (
                        SELECT MAX(latest_return.return_request_id)
                        FROM pet_return_requests latest_return
                        WHERE latest_return.animal_id = r.animal_id
                          AND latest_return.organization_id = r.organization_id
                    )
                    THEN 1
                    ELSE 0
                END AS is_latest_return_request,

                a.name AS pet_name,
                a.species,
                a.image_path,
                a.adoption_status
             FROM pet_return_requests r
             JOIN animals a ON a.animal_id = r.animal_id
             JOIN user_adoption_applications app ON app.application_id = r.application_id
             WHERE r.organization_id = ?
                 AND r.status NOT IN (
                    'Awaiting Adopter Response',
                    'Declined by Adopter'
                )
             ORDER BY
                CASE WHEN r.status = 'Pending' THEN 0 ELSE 1 END,
                r.created_at DESC`,
            [organizationId]
        );

        return res.json({
            success: true,
            requests
        });

    } catch (error) {
        console.error("Get Pet Return Requests Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to retrieve return requests."
        });
    }
};

// =====================================================
// GET ORGANIZATION'S PREVIOUS PET RETURN REQUEST HISTORY
// =====================================================
exports.getPetReturnRequestHistory = async (req, res) => {
    const accountId = req.session?.accountId;
    const applicationId = Number(req.params.applicationId);

    if (!accountId) {
        return res.status(401).json({
            success: false,
            message: "Unauthorized."
        });
    }

    if (!Number.isInteger(applicationId) || applicationId <= 0) {
        return res.status(400).json({
            success: false,
            message: "Invalid application ID."
        });
    }

    try {
        // Get the logged-in organization's ID
        const [orgRows] = await pool.query(
            `SELECT organization_id
             FROM organizations
             WHERE account_id = ?
             LIMIT 1`,
            [accountId]
        );

        if (!orgRows.length) {
            return res.status(404).json({
                success: false,
                message: "Organization not found."
            });
        }

        const organizationId = orgRows[0].organization_id;

        // Retrieve previous return requests belonging to this organization
        const [history] = await pool.query(
            `
            SELECT
                h.history_id,
                h.return_request_id,
                h.application_id,
                h.adopter_id,
                h.animal_id,
                h.return_reason,
                h.status,
                h.organization_response,
                h.adopter_return_photo,
                h.organization_received_photo,
                h.org_reject_proof,
                h.created_at,
                h.updated_at,
                h.archived_at
            FROM pet_return_history h
            WHERE h.application_id = ?
              AND h.organization_id = ?
            ORDER BY h.archived_at DESC, h.created_at DESC
            `,
            [applicationId, organizationId]
        );

        return res.status(200).json({
            success: true,
            history
        });

    } catch (error) {
        console.error("Get Organization Return Request History Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to retrieve return request history."
        });
    }
};

// PATCH: Approve or reject a return request
exports.updatePetReturnRequestStatus = async (req, res) => {
    const accountId = req.session?.accountId;
    const { id } = req.params;
    const { status, organization_response } = req.body;

    if (!accountId) {
        return res.status(401).json({
            success: false,
            message: "Unauthorized."
        });
    }

    if (!["Approved", "Rejected"].includes(status)) {
        return res.status(400).json({
            success: false,
            message: "Status must be Approved or Rejected."
        });
    }

    const responseText = typeof organization_response === "string"
            ? organization_response.trim()
            : "";

    if (
        organization_response != null &&
        typeof organization_response !== "string" 
        // ||organization_response.length > 1000)
    ) {
        return res.status(400).json({
            success: false,
            message: "Organization response must be valid text."
        });
    }

    if (responseText.length > 1000) {
        return res.status(400).json({
            success: false,
            message: "Organization response must not exceed 1000 characters."
        });
    }

    // Rejection requires both a reason and a proof photo.
    if (status === "Rejected") {
        if (!responseText) {
            return res.status(400).json({
                success: false,
                message: "Please provide a reason for rejecting this return request."
            });
        }

        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: "Please upload supporting proof for the rejection."
            });
        }
    }

    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        const [orgRows] = await connection.query(
            `SELECT organization_id
             FROM organizations
             WHERE account_id = ?
             LIMIT 1`,
            [accountId]
        );

        if (!orgRows.length) {
            await connection.rollback();

            return res.status(404).json({
                success: false,
                message: "Organization not found."
            });
        }

        const organizationId = orgRows[0].organization_id;

        const [requestRows] = await connection.query(
            `SELECT
                r.return_request_id,
                r.application_id,
                r.animal_id,
                r.status,
                r.request_initiator,
                r.adopter_response,
                app.status AS application_status,
                ad.account_id AS adopter_account_id,
                a.name AS pet_name,
                a.adoption_status
             FROM pet_return_requests r
             JOIN user_adoption_applications app
                ON app.application_id = r.application_id
             JOIN adopters ad
                ON ad.adopter_id = r.adopter_id
             JOIN animals a ON a.animal_id = r.animal_id
             WHERE r.return_request_id = ?
               AND r.organization_id = ?
               AND a.organization_id = ?
             FOR UPDATE`,
            [id, organizationId, organizationId]
        );

        if (!requestRows.length) {
            await connection.rollback();

            return res.status(404).json({
                success: false,
                message: "Return request not found or unauthorized."
            });
        }

        const request = requestRows[0];

        // Organization-initiated requests must first receive the adopter's response.
        if ( request.request_initiator === "Organization" && !request.adopter_response) {
            await connection.rollback();
        
            return res.status(409).json({
                success: false,
                message: "The adopter must respond to the organization's return request first."
            });
        }

        if (request.status !== "Pending") {
            await connection.rollback();

            return res.status(409).json({
                success: false,
                message: "This return request has already been processed."
            });
        }

        if (status === "Approved" && !["Approved", "Received"].includes(request.application_status)) {
            await connection.rollback();

            return res.status(409).json({
                success: false,
                message: "The adoption application is no longer eligible for return approval."
            });
        }

        if (
            status === "Approved" &&
            request.adoption_status !== "Adopted"
        ) {
            await connection.rollback();

            return res.status(409).json({
                success: false,
                message: "The pet is not currently marked as Adopted."
            });
        }

        // Upload rejection proof to Cloudinary only when rejecting.
        let rejectionProofUrl = null;

        if (status === "Rejected") {
            rejectionProofUrl = await uploadToCloudinary(
                req.file,
                "pawpon/pet-proof"
            );
        }

        await connection.query(
            `UPDATE pet_return_requests
             SET status = ?,
                 organization_response = ?,
                 org_reject_proof = CASE
                    WHEN ? = 'Rejected' THEN ?
                    ELSE org_reject_proof
                 END,
                 updated_at = NOW()
             WHERE return_request_id = ?
               AND status = 'Pending'`,
            [
                status,
                // organization_response?.trim() || null,
                responseText || null,
                status,
                rejectionProofUrl,
                id
            ]
        );

        await connection.commit();

        // Notify the adopter about the return request status.
        if (request.adopter_account_id) {
            await createNotification(
                request.adopter_account_id,
                `Pet Return Request ${status}`,
                status === "Approved"
                    ? `Your return request for ${request.pet_name} has been approved by the organization.`
                    : `Your return request for ${request.pet_name} has been rejected. Reason: ${responseText}`,
                "pet_return_status",
                "/org/adoption?tab=returns"
            );
        }

        return res.json({
            success: true,
            message: `Return request ${status.toLowerCase()} successfully.`,
            status
        });

    } catch (error) {
        await connection.rollback();

        console.error("Update Pet Return Request Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to process return request."
        });

    } finally {
        connection.release();
    }
};


// PATCH: Organization decides after adopter declines an organization-initiated return request
exports.respondToDeclinedOrganizationReturnRequest = async (req, res) => {
    const accountId = req.session?.accountId;
    const { id } = req.params;
    const { action, organization_response } = req.body;

    if (!accountId) {
        return res.status(401).json({
            success: false,
            message: "Unauthorized."
        });
    }

    if (!["proceed", "cancel"].includes(action)) {
        return res.status(400).json({
            success: false,
            message: "Invalid organization decision."
        });
    }

    const responseText =
        typeof organization_response === "string"
            ? organization_response.trim()
            : "";

    if (!responseText || responseText.length > 1000) {
        return res.status(400).json({
            success: false,
            message: "Please provide a response (maximum 1000 characters)."
        });
    }

    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        const [orgRows] = await connection.query(
            `SELECT organization_id
             FROM organizations
             WHERE account_id = ?
             LIMIT 1`,
            [accountId]
        );

        if (!orgRows.length) {
            await connection.rollback();
            return res.status(404).json({
                success: false,
                message: "Organization not found."
            });
        }

        const organizationId = orgRows[0].organization_id;

        const [requestRows] = await connection.query(
            `SELECT
                r.return_request_id,
                r.status,
                r.request_initiator,
                r.application_id,
                r.adopter_id,
                r.animal_id,
                app.status AS application_status,
                ad.account_id AS adopter_account_id,
                a.name AS pet_name,
                a.adoption_status
             FROM pet_return_requests r
             JOIN user_adoption_applications app
                ON app.application_id = r.application_id
             JOIN adopters ad
                ON ad.adopter_id = r.adopter_id
             JOIN animals a
                ON a.animal_id = r.animal_id
             WHERE r.return_request_id = ?
               AND r.organization_id = ?
               AND a.organization_id = ?
             FOR UPDATE`,
            [id, organizationId, organizationId]
        );

        if (!requestRows.length) {
            await connection.rollback();
            return res.status(404).json({
                success: false,
                message: "Return request not found or unauthorized."
            });
        }

        const request = requestRows[0];

        if (
            request.request_initiator !== "Organization" ||
            request.status !== "Declined by Adopter"
        ) {
            await connection.rollback();
            return res.status(409).json({
                success: false,
                message: "This request is not awaiting an organization decision."
            });
        }

        if (
            !["Approved", "Received"].includes(request.application_status) ||
            request.adoption_status !== "Adopted"
        ) {
            await connection.rollback();
            return res.status(409).json({
                success: false,
                message: "The pet is no longer eligible for return processing."
            });
        }

        const newStatus = action === "proceed" ? "Approved" : "Rejected";

        await connection.query(
            `UPDATE pet_return_requests
             SET status = ?,
                 organization_response = ?,
                 updated_at = NOW()
             WHERE return_request_id = ?
               AND status = 'Declined by Adopter'`,
            [newStatus, responseText, id]
        );

        await connection.commit();

        if (request.adopter_account_id) {
            await createNotification(
                request.adopter_account_id,
                action === "proceed"
                    ? "Pet Return Request – Organization Decision"
                    : "Pet Return Request Cancelled",
                action === "proceed"
                    ? `The organization has decided to proceed with the return of ${request.pet_name}. Response: ${responseText}`
                    : `The organization has cancelled the return request for ${request.pet_name}. Response: ${responseText}`,
                "pet_return_status",
                "/user/application"
            );
        }

        return res.json({
            success: true,
            message: action === "proceed"
                ? "The organization will proceed with the pet return."
                : "The pet return request has been cancelled.",
            status: newStatus
        });

    } catch (error) {
        await connection.rollback();
        console.error("Organization Return Decision Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to process the organization decision."
        });
    } finally {
        connection.release();
    }
};

exports.confirmPetReturnReceived = async (req, res) => {
    const accountId = req.session?.accountId;
    const { id } = req.params;

    if (!accountId) {
        return res.status(401).json({
            success: false,
            message: "Unauthorized."
        });
    }

    if (!req.file) {
        return res.status(400).json({
            success: false,
            message: "Please upload a photo confirming receipt of the pet."
        });
    }

    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        const [orgRows] = await connection.query(
            `SELECT organization_id
             FROM organizations
             WHERE account_id = ?
             LIMIT 1`,
            [accountId]
        );

        if (!orgRows.length) {
            await connection.rollback();

            return res.status(404).json({
                success: false,
                message: "Organization not found."
            });
        }

        const organizationId = orgRows[0].organization_id;

        const [requestRows] = await connection.query(
            `SELECT
                r.return_request_id,
                r.application_id,
                r.status,
                r.request_initiator,
                r.adopter_return_photo,
                r.organization_received_photo,
                app.status AS application_status,
                a.adoption_status
             FROM pet_return_requests r
             JOIN user_adoption_applications app
                ON app.application_id = r.application_id
             JOIN animals a
                ON a.animal_id = r.animal_id
             WHERE r.return_request_id = ?
               AND r.organization_id = ?
               AND a.organization_id = ?
             FOR UPDATE`,
            [id, organizationId, organizationId]
        );

        if (!requestRows.length) {
            await connection.rollback();

            return res.status(404).json({
                success: false,
                message: "Return request not found or unauthorized."
            });
        }

        const request = requestRows[0];

        if (request.status !== "Approved") {
            await connection.rollback();

            return res.status(409).json({
                success: false,
                message: "Only approved return requests can be confirmed."
            });
        }

        if ( request.request_initiator !== "Organization" && !request.adopter_return_photo) {
            await connection.rollback();

            return res.status(400).json({
                success: false,
                message: "The adopter's return proof photo is missing."
            });
        }

        if (request.organization_received_photo) {
            await connection.rollback();

            return res.status(409).json({
                success: false,
                message: "Receipt has already been confirmed."
            });
        }

        if (!["Approved", "Received"].includes(request.application_status)) {
            await connection.rollback();

            return res.status(409).json({
                success: false,
                message: "The adoption application is not eligible for return confirmation."
            });
        }

        if (request.adoption_status !== "Adopted") {
            await connection.rollback();

            return res.status(409).json({
                success: false,
                message: "The pet is not currently marked as Adopted."
            });
        }

        // const organizationReceivedPhoto =
        //     `uploads/pet-proof/${req.file.filename}`;

        const organizationReceivedPhoto = await uploadToCloudinary(
            req.file,
            "pawpon/pet-proof"
        );

        await connection.query(
            `UPDATE pet_return_requests
             SET status = 'Returned',
                 organization_received_photo = ?,
                 updated_at = NOW()
             WHERE return_request_id = ?
               AND status = 'Approved'`,
            [organizationReceivedPhoto, id]
        );

        await connection.query(
            `UPDATE user_adoption_applications
             SET status = 'Returned',
                 updated_at = NOW()
             WHERE application_id = ?
               AND status IN ('Approved', 'Received')`,
            [request.application_id]
        );

        await connection.commit();

        return res.json({
            success: true,
            message: "Pet receipt confirmed successfully. The return status is now Returned.",
            status: "Returned"
        });

    } catch (error) {
        await connection.rollback();

        console.error("Confirm Pet Return Received Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to confirm pet receipt.",
            details: error.message,
            code: error.code,
            sqlMessage: error.sqlMessage
        });

    } finally {
        connection.release();
    }
};

// PATCH: Mark an approved returned pet as available for adoption
exports.markReturnedPetAsAvailable = async (req, res) => {
    const accountId = req.session?.accountId;
    const { id } = req.params;

    if (!accountId) {
        return res.status(401).json({
            success: false,
            message: "Unauthorized."
        });
    }

    const connection = await pool.getConnection();

    try {
        await connection.beginTransaction();

        const [orgRows] = await connection.query(
            `SELECT organization_id
             FROM organizations
             WHERE account_id = ?
             LIMIT 1`,
            [accountId]
        );

        if (!orgRows.length) {
            await connection.rollback();
            return res.status(404).json({
                success: false,
                message: "Organization not found."
            });
        }

        const organizationId = orgRows[0].organization_id;

        const [requestRows] = await connection.query(
            `SELECT
                r.return_request_id,
                r.status AS return_status,
                app.status AS application_status,
                a.animal_id,
                a.adoption_status
             FROM pet_return_requests r
             JOIN user_adoption_applications app
                ON app.application_id = r.application_id
             JOIN animals a
                ON a.animal_id = r.animal_id
             WHERE r.return_request_id = ?
               AND r.organization_id = ?
               AND a.organization_id = ?
             FOR UPDATE`,
            [id, organizationId, organizationId]
        );

        if (!requestRows.length) {
            await connection.rollback();
            return res.status(404).json({
                success: false,
                message: "Return request not found or unauthorized."
            });
        }

        const request = requestRows[0];

        if (
            request.return_status !== "Returned" ||
            request.application_status !== "Returned"
        ) {
            await connection.rollback();
            return res.status(409).json({
                success: false,
                message: "Only pets confirmed as received can be marked as available."
            });
        }

        if (request.adoption_status !== "Adopted") {
            await connection.rollback();
            return res.status(409).json({
                success: false,
                message: "The pet is not currently marked as Adopted."
            });
        }

        await connection.query(
            `UPDATE animals
             SET adoption_status = 'Available'
             WHERE animal_id = ?
               AND organization_id = ?
               AND adoption_status = 'Adopted'`,
            [request.animal_id, organizationId]
        );

        await connection.commit();
    
        return res.json({
            success: true,
            message: "The returned pet is now available for adoption."
        });
        
    } catch (error) {
        await connection.rollback();

        console.error("Mark Returned Pet Available Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to mark the returned pet as available."
        });
    } finally {
        connection.release();
    }
};
