const db = require("../config/db");

exports.createServiceRequest = (req, res) => {
  const client_id = req.user.user_id;

  const {
    agency_id,
    technician_id,
    category_id,
    service_description,
    service_address,
    service_date,
    service_time,
  } = req.body;

  if (!agency_id && !technician_id) {
    return res.status(400).json({
      message: "Please select an agency or technician.",
    });
  }

  if (
    !service_description?.trim() ||
    !service_address?.trim() ||
    !service_date ||
    !service_time
  ) {
    return res.status(400).json({
      message: "Service description, address, date and time are required.",
    });
  }

  if (agency_id && (!technician_id || !category_id)) {
    return res.status(400).json({
      message: "Please select an agency, service category and technician.",
    });
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(service_date))) {
    return res.status(400).json({
      message: "Invalid service date.",
    });
  }

  if (!/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(String(service_time))) {
    return res.status(400).json({
      message: "Invalid service time.",
    });
  }

  const normalizedTime =
    service_time.length === 5 ? `${service_time}:00` : service_time;

  // Preserve the existing independent technician booking flow.
  const createRequest = () => {
    const sql = `
      INSERT INTO service_requests
      (
        client_id,
        agency_id,
        technician_id,
        service_description,
        service_address,
        service_date,
        service_time
      )
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `;

    db.query(
      sql,
      [
        client_id,
        agency_id || null,
        technician_id || null,
        service_description.trim(),
        service_address.trim(),
        service_date,
        normalizedTime,
      ],
      (err, result) => {
        if (err) {
          console.error("Error creating service request:", err);

          return res.status(500).json({
            message: "Error creating service request.",
          });
        }

        return res.status(201).json({
          message: "Service request created successfully.",
          request_id: result.insertId,
        });
      },
    );
  };

  // Independent technician requests remain unchanged.
  if (!agency_id) {
    return createRequest();
  }

  // Verify that the agency is approved.
  const agencySql = `
    SELECT agency_id
    FROM agency_profiles
    WHERE agency_id = ?
    AND is_verified = 1
  `;

  db.query(agencySql, [agency_id], (agencyErr, agencyResults) => {
    if (agencyErr) {
      console.error("Error checking agency verification:", agencyErr);

      return res.status(500).json({
        message: "Error verifying agency.",
      });
    }

    if (agencyResults.length === 0) {
      return res.status(400).json({
        message:
          "This agency is not verified and cannot receive service requests.",
      });
    }

    // Verify that the technician belongs to this agency
    // and provides the selected category.
    const technicianSql = `
      SELECT technician_id
      FROM technician_profiles
      WHERE technician_id = ?
      AND agency_id = ?
      AND category_id = ?
      AND employment_type = 'Agency'
      AND is_verified = 1
    `;

    db.query(
      technicianSql,
      [technician_id, agency_id, category_id],
      (technicianErr, technicianResults) => {
        if (technicianErr) {
          console.error("Error verifying agency technician:", technicianErr);

          return res.status(500).json({
            message: "Unable to verify the selected technician.",
          });
        }

        if (technicianResults.length === 0) {
          return res.status(400).json({
            message:
              "The selected technician does not belong to this agency or service category.",
          });
        }

        // Determine the weekday of the requested service date.
        const date = new Date(`${service_date}T00:00:00.000Z`);

        const weekdays = [
          "Sunday",
          "Monday",
          "Tuesday",
          "Wednesday",
          "Thursday",
          "Friday",
          "Saturday",
        ];

        const requestedDay = weekdays[date.getUTCDay()];

        // Calculate the end of the 30-minute appointment.
        const [hours, minutes] = normalizedTime.split(":").map(Number);
        const endMinutes = hours * 60 + minutes + 30;

        // Do not allow an appointment to extend into the next day.
        if (endMinutes > 1440) {
          return res.status(400).json({
            message: "The selected appointment time is invalid.",
          });
        }

        const endTime =
          `${String(Math.floor(endMinutes / 60)).padStart(2, "0")}:` +
          `${String(endMinutes % 60).padStart(2, "0")}:00`;

        // Verify that the appointment fits the technician's schedule.
        const availabilitySql = `
          SELECT availability_id
          FROM availability
          WHERE technician_id = ?
          AND LOWER(available_day) = LOWER(?)
          AND available_from <= ?
          AND available_to >= ?
          LIMIT 1
        `;

        db.query(
          availabilitySql,
          [technician_id, requestedDay, normalizedTime, endTime],
          (availabilityErr, availabilityResults) => {
            if (availabilityErr) {
              console.error(
                "Error checking technician schedule:",
                availabilityErr,
              );

              return res.status(500).json({
                message: "Unable to verify technician schedule.",
              });
            }

            if (availabilityResults.length === 0) {
              return res.status(400).json({
                message:
                  "The selected technician is not available at the requested date and time.",
              });
            }

            // Start a transaction to prevent simultaneous bookings.
            db.getConnection((connectionErr, connection) => {
              if (connectionErr) {
                console.error(
                  "Error getting database connection:",
                  connectionErr,
                );

                return res.status(500).json({
                  message: "Unable to process the service request.",
                });
              }

              const finishWithError = (status, message) => {
                connection.rollback(() => {
                  connection.release();
                  return res.status(status).json({ message });
                });
              };

              connection.beginTransaction((transactionErr) => {
                if (transactionErr) {
                  console.error(
                    "Error starting booking transaction:",
                    transactionErr,
                  );
                  connection.release();

                  return res.status(500).json({
                    message: "Unable to process the service request.",
                  });
                }

                // Lock this technician's profile row.
                // Other booking transactions for this technician
                // must wait until this transaction finishes.
                const lockSql = `
                  SELECT technician_id
                  FROM technician_profiles
                  WHERE technician_id = ?
                  FOR UPDATE
                `;

                connection.query(
                  lockSql,
                  [technician_id],
                  (lockErr, lockedTechnicians) => {
                    if (lockErr) {
                      console.error("Error locking technician:", lockErr);

                      return finishWithError(
                        500,
                        "Unable to verify technician booking availability.",
                      );
                    }

                    if (lockedTechnicians.length === 0) {
                      return finishWithError(
                        400,
                        "The selected technician could not be found.",
                      );
                    }

                    // Check for overlapping pending or accepted appointments.
                    const conflictSql = `
                      SELECT request_id
                      FROM service_requests
                      WHERE technician_id = ?
                      AND service_date = ?
                      AND request_status IN ('pending', 'accepted')
                      AND service_time < ?
                      AND ADDTIME(service_time, '00:30:00') > ?
                      LIMIT 1
                    `;

                    connection.query(
                      conflictSql,
                      [technician_id, service_date, endTime, normalizedTime],
                      (conflictErr, conflictingRequests) => {
                        if (conflictErr) {
                          console.error(
                            "Error checking booking conflicts:",
                            conflictErr,
                          );

                          return finishWithError(
                            500,
                            "Unable to check existing appointments.",
                          );
                        }

                        if (conflictingRequests.length > 0) {
                          return finishWithError(
                            409,
                            "This technician already has an appointment during that time. Please select another time.",
                          );
                        }

                        // No conflict: insert the agency service request.
                        const insertSql = `
                          INSERT INTO service_requests
                          (
                            client_id,
                            agency_id,
                            technician_id,
                            service_description,
                            service_address,
                            service_date,
                            service_time
                          )
                          VALUES (?, ?, ?, ?, ?, ?, ?)
                        `;

                        connection.query(
                          insertSql,
                          [
                            client_id,
                            agency_id,
                            technician_id,
                            service_description.trim(),
                            service_address.trim(),
                            service_date,
                            normalizedTime,
                          ],
                          (insertErr, result) => {
                            if (insertErr) {
                              console.error(
                                "Error creating agency service request:",
                                insertErr,
                              );

                              return finishWithError(
                                500,
                                "Error creating service request.",
                              );
                            }

                            connection.commit((commitErr) => {
                              if (commitErr) {
                                console.error(
                                  "Error committing service request:",
                                  commitErr,
                                );

                                return finishWithError(
                                  500,
                                  "Unable to complete the service request.",
                                );
                              }

                              connection.release();

                              return res.status(201).json({
                                message:
                                  "Service request created successfully.",
                                request_id: result.insertId,
                              });
                            });
                          },
                        );
                      },
                    );
                  },
                );
              });
            });
          },
        );
      },
    );
  });
};

exports.getAllServiceRequests = (req, res) => {
  const sql = `
        SELECT
            sr.request_id,

            sr.client_id,
            client.full_name AS client_name,

            sr.agency_id,
            agency.company_name AS agency_name,

            sr.technician_id,
            technician.full_name AS technician_name,

            sr.service_description,
            sr.service_address,
            sr.service_date,
            sr.service_time,
            sr.request_status,
            sr.request_date

        FROM service_requests sr

        JOIN users client
            ON sr.client_id = client.user_id

        LEFT JOIN agency_profiles agency
            ON sr.agency_id = agency.agency_id

        LEFT JOIN technician_profiles tp
            ON sr.technician_id = tp.technician_id

        LEFT JOIN users technician
            ON tp.user_id = technician.user_id

        ORDER BY sr.request_id DESC
    `;

  db.query(sql, (err, results) => {
    if (err) {
      console.error("Error fetching requests:", err);

      return res.status(500).json({
        message: "Error fetching requests",
        error: err,
      });
    }

    return res.status(200).json(results);
  });
};

exports.getServiceRequestById = (req, res) => {
  const { id } = req.params;

  const sql = `

        SELECT *

        FROM service_requests

        WHERE request_id = ?

    `;

  db.query(sql, [id], (err, results) => {
    if (err) {
      return res.status(500).json({
        message: "Error fetching request",
        error: err,
      });
    }

    if (results.length === 0) {
      return res.status(404).json({
        message: "Request not found",
      });
    }

    res.status(200).json(results[0]);
  });
};

exports.getClientRequests = (req, res) => {
  const { clientId } = req.params;

  const sql = `

        SELECT *

        FROM service_requests

        WHERE client_id = ?

        ORDER BY request_id DESC

    `;

  db.query(sql, [clientId], (err, results) => {
    if (err) {
      return res.status(500).json({
        message: "Error fetching requests",
        error: err,
      });
    }

    res.status(200).json(results);
  });
};

exports.getTechnicianRequests = (req, res) => {
  const { technicianId } = req.params;

  const sql = `
        SELECT
            sr.request_id,
            sr.client_id,
            client.full_name AS client_name,

            CASE
                WHEN sr.request_status = 'accepted'
                THEN client.phone
                ELSE NULL
            END AS client_phone,

            CASE
                WHEN sr.request_status = 'accepted'
                THEN client.email
                ELSE NULL
            END AS client_email,

            sr.technician_id,
            sr.service_description,
            sr.service_address,
            sr.service_date,
            sr.service_time,
            sr.request_status,
            sr.request_date

        FROM service_requests sr

        JOIN users client
            ON sr.client_id = client.user_id

        WHERE sr.technician_id = ?

        ORDER BY sr.request_id DESC
    `;

  db.query(sql, [technicianId], (err, results) => {
    if (err) {
      console.error("Error fetching technician requests:", err);

      return res.status(500).json({
        message: "Error fetching service requests",
      });
    }

    return res.status(200).json(results);
  });
};

// Accept or reject a service request assigned to the logged-in technician
exports.updateRequestStatus = (req, res) => {
  const { id } = req.params;
  const { request_status } = req.body;

  const user_id = req.user.user_id;

  // Only allow accepting or rejecting requests
  const allowedStatuses = ["accepted", "rejected"];

  if (!allowedStatuses.includes(request_status)) {
    return res.status(400).json({
      message: "Invalid request status",
    });
  }

  // Find the technician profile belonging to the logged-in user
  const technicianSql = `
        SELECT technician_id
        FROM technician_profiles
        WHERE user_id = ?
    `;

  db.query(technicianSql, [user_id], (err, results) => {
    if (err) {
      console.error(err);

      return res.status(500).json({
        message: "Error finding technician profile",
      });
    }

    if (results.length === 0) {
      return res.status(403).json({
        message: "Only technicians can update requests",
      });
    }

    const technician_id = results[0].technician_id;

    // Update only requests assigned to this technician
    // that are still pending
    const updateSql = `
            UPDATE service_requests
            SET request_status = ?
            WHERE request_id = ?
            AND technician_id = ?
            AND request_status = 'pending'
        `;

    db.query(
      updateSql,
      [request_status, id, technician_id],
      (updateErr, result) => {
        if (updateErr) {
          console.error(updateErr);

          return res.status(500).json({
            message: "Error updating service request",
          });
        }

        if (result.affectedRows === 0) {
          return res.status(404).json({
            message:
              "Request not found, already processed, or not assigned to you",
          });
        }

        return res.status(200).json({
          message: `Service request ${request_status} successfully`,
          request_id: id,
          request_status,
        });
      },
    );
  });
};

// Mark an accepted service request as completed
exports.completeRequest = (req, res) => {
  const { id } = req.params;

  const user_id = req.user.user_id;

  const technicianSql = `
        SELECT technician_id
        FROM technician_profiles
        WHERE user_id = ?
    `;

  db.query(technicianSql, [user_id], (err, results) => {
    if (err) {
      console.error("Error finding technician profile:", err);
      return res.status(500).json({
        message: "Error finding technician profile",
      });
    }

    if (results.length === 0) {
      return res.status(403).json({
        message: "Only technicians can complete service requests",
      });
    }

    const technician_id = results[0].technician_id;

    const updateSql = `
            UPDATE service_requests
            SET request_status = 'completed'
            WHERE request_id = ?
            AND technician_id = ?
            AND request_status = 'accepted'
        `;

    db.query(updateSql, [id, technician_id], (updateErr, result) => {
      if (updateErr) {
        console.error("Error completing service request:", updateErr);

        return res.status(500).json({
          message: "Error completing service request",
        });
      }

      if (result.affectedRows === 0) {
        return res.status(404).json({
          message:
            "Request not found, not assigned to you, or is not currently accepted",
        });
      }

      return res.status(200).json({
        message: "Service request completed successfully",
        request_id: id,
        request_status: "completed",
      });
    });
  });
};

// Get service requests for the logged-in client only

// Get service requests for the logged-in client only
exports.getMyRequests = (req, res) => {
  const clientId = req.user.user_id;

  const sql = `
        SELECT
            sr.request_id,
            sr.client_id,

            sr.agency_id,
            agency.company_name AS agency_name,

            sr.technician_id,
            technician.full_name AS technician_name,

            CASE
                WHEN sr.request_status = 'accepted'
                THEN technician.phone
                ELSE NULL
            END AS technician_phone,

            CASE
                WHEN sr.request_status = 'accepted'
                THEN technician.email
                ELSE NULL
            END AS technician_email,

            sr.service_description,
            sr.service_address,
            sr.service_date,
            sr.service_time,
            sr.request_status,
            sr.request_date,

            CASE
                WHEN r.review_id IS NOT NULL
                THEN 1
                ELSE 0
            END AS has_review

        FROM service_requests sr

        LEFT JOIN agency_profiles agency
            ON sr.agency_id = agency.agency_id

        LEFT JOIN technician_profiles tp
            ON sr.technician_id = tp.technician_id

        LEFT JOIN users technician
            ON tp.user_id = technician.user_id

        LEFT JOIN reviews r
            ON r.request_id = sr.request_id

        WHERE sr.client_id = ?

        ORDER BY sr.request_id DESC
    `;

  db.query(sql, [clientId], (err, results) => {
    if (err) {
      console.error("Error fetching client requests:", err);

      return res.status(500).json({
        message: "Error fetching your service requests",
      });
    }

    return res.status(200).json(results);
  });
};

// Get service requests belonging to the logged-in agency
exports.getMyAgencyRequests = (req, res) => {
  const userId = req.user.user_id;

  const sql = `
        SELECT
            sr.request_id,

            sr.client_id,
            client.full_name AS client_name,
            client.phone AS client_phone,
            client.email AS client_email,

            sr.agency_id,
            agency.company_name AS agency_name,

            sr.technician_id,
            technician.full_name AS technician_name,

            sr.service_description,
            sr.service_address,
            sr.service_date,
            sr.service_time,
            sr.request_status,
            sr.request_date

        FROM service_requests sr

        JOIN agency_profiles agency
            ON sr.agency_id = agency.agency_id

        JOIN users client
            ON sr.client_id = client.user_id

        LEFT JOIN technician_profiles tp
            ON sr.technician_id = tp.technician_id

        LEFT JOIN users technician
            ON tp.user_id = technician.user_id

        WHERE agency.user_id = ?

        ORDER BY sr.request_id DESC
    `;

  db.query(sql, [userId], (err, results) => {
    if (err) {
      console.error("Error fetching agency service requests:", err);

      return res.status(500).json({
        message: "Error fetching agency service requests",
      });
    }

    return res.status(200).json(results);
  });
};

// Accept or reject a service request assigned to the logged-in agency
exports.updateAgencyRequestStatus = (req, res) => {
  const { id } = req.params;
  const { request_status } = req.body;

  const userId = req.user.user_id;

  // --------------------------------------------------
  // Only allow accepted or rejected
  // --------------------------------------------------

  const allowedStatuses = ["accepted", "rejected"];

  if (!allowedStatuses.includes(request_status)) {
    return res.status(400).json({
      message: "Invalid request status",
    });
  }

  // --------------------------------------------------
  // Find the agency belonging to the logged-in user
  // --------------------------------------------------

  const agencySql = `
        SELECT agency_id
        FROM agency_profiles
        WHERE user_id = ?
    `;

  db.query(agencySql, [userId], (err, results) => {
    if (err) {
      console.error("Error finding agency profile:", err);

      return res.status(500).json({
        message: "Error finding agency profile",
      });
    }

    if (results.length === 0) {
      return res.status(403).json({
        message: "Only agencies can update agency requests",
      });
    }

    const agencyId = results[0].agency_id;

    // --------------------------------------------------
    // Update only requests belonging to this agency
    // that are still pending
    // --------------------------------------------------

    const updateSql = `
                UPDATE service_requests

                SET request_status = ?

                WHERE request_id = ?
                AND agency_id = ?
                AND request_status = 'pending'
            `;

    db.query(updateSql, [request_status, id, agencyId], (updateErr, result) => {
      if (updateErr) {
        console.error("Error updating agency request:", updateErr);

        return res.status(500).json({
          message: "Error updating service request",
        });
      }

      if (result.affectedRows === 0) {
        return res.status(404).json({
          message:
            "Request not found, already processed, or not assigned to your agency",
        });
      }

      return res.status(200).json({
        message: `Service request ${request_status} successfully`,

        request_id: id,

        request_status,
      });
    });
  });
};

// Assign one of the agency's technicians to an accepted service request
exports.assignAgencyTechnician = (req, res) => {
  const { id } = req.params;
  const { technician_id } = req.body;

  const userId = req.user.user_id;

  // --------------------------------------------------
  // Validate technician selection
  // --------------------------------------------------

  if (!technician_id) {
    return res.status(400).json({
      message: "Technician is required.",
    });
  }

  // --------------------------------------------------
  // Find the agency belonging to the logged-in user
  // --------------------------------------------------

  const agencySql = `
        SELECT agency_id
        FROM agency_profiles
        WHERE user_id = ?
    `;

  db.query(agencySql, [userId], (err, agencyResults) => {
    if (err) {
      console.error("Error finding agency profile:", err);

      return res.status(500).json({
        message: "Error finding agency profile",
      });
    }

    if (agencyResults.length === 0) {
      return res.status(403).json({
        message: "Only agencies can assign technicians",
      });
    }

    const agencyId = agencyResults[0].agency_id;

    // --------------------------------------------------
    // Make sure the technician belongs to this agency
    // --------------------------------------------------

    const technicianSql = `
                SELECT technician_id
                FROM technician_profiles
                WHERE technician_id = ?
                AND agency_id = ?
                AND employment_type = 'Agency'
            `;

    db.query(
      technicianSql,
      [technician_id, agencyId],
      (technicianErr, technicianResults) => {
        if (technicianErr) {
          console.error("Error checking technician:", technicianErr);

          return res.status(500).json({
            message: "Error checking technician",
          });
        }

        if (technicianResults.length === 0) {
          return res.status(400).json({
            message: "Selected technician does not belong to your agency",
          });
        }

        // --------------------------------------------------
        // Assign technician to the agency request
        //
        // Request must already be accepted by agency.
        // --------------------------------------------------

        const updateSql = `
                        UPDATE service_requests

                        SET technician_id = ?

                        WHERE request_id = ?
                        AND agency_id = ?
                        AND request_status = 'accepted'
                    `;

        db.query(
          updateSql,
          [technician_id, id, agencyId],
          (updateErr, result) => {
            if (updateErr) {
              console.error("Error assigning technician:", updateErr);

              return res.status(500).json({
                message: "Error assigning technician",
              });
            }

            if (result.affectedRows === 0) {
              return res.status(404).json({
                message:
                  "Request not found, not accepted, or does not belong to your agency",
              });
            }

            return res.status(200).json({
              message: "Technician assigned successfully",

              request_id: id,

              technician_id,
            });
          },
        );
      },
    );
  });
};
