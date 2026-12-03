const db = require("../config/db");

/*
|--------------------------------------------------------------------------
| Create Technician
|--------------------------------------------------------------------------
*/

const createTechnician = (technicianData, callback) => {
  // Get one dedicated connection from the pool
  db.getConnection((connectionError, connection) => {
    if (connectionError) {
      return callback(connectionError);
    }

    // Begin transaction
    connection.beginTransaction((transactionError) => {
      if (transactionError) {
        connection.release();
        return callback(transactionError);
      }

      // Helper for rolling back and releasing connection
      const handleError = (error) => {
        connection.rollback(() => {
          connection.release();
          callback(error);
        });
      };

      // 1. Generate user ID
      connection.query(
        "SELECT NEXTVAL(users_user_id_seq) AS user_id",
        (userSeqError, userRows) => {
          if (userSeqError) {
            return handleError(userSeqError);
          }

          const userId = userRows[0].user_id;

          // 2. Generate technician ID
          connection.query(
            "SELECT NEXTVAL(technician_id_seq) AS technician_id",
            (technicianSeqError, technicianRows) => {
              if (technicianSeqError) {
                return handleError(technicianSeqError);
              }

              const technicianId = technicianRows[0].technician_id;

              // 3. Insert user account
              const userSql = `
                                INSERT INTO users
                                (
                                    user_id,
                                    full_name,
                                    email,
                                    phone,
                                    password,
                                    role
                                )
                                VALUES (?, ?, ?, ?, ?, 'technician')
                            `;

              connection.query(
                userSql,
                [
                  userId,
                  technicianData.full_name,
                  technicianData.email,
                  technicianData.phone,
                  technicianData.password,
                ],
                (userError) => {
                  if (userError) {
                    return handleError(userError);
                  }

                  // 4. Insert technician profile
                  const technicianSql = `
                                        INSERT INTO technician_profiles
                                        (
                                            technician_id,
                                            user_id,
                                            category_id,
                                            location,
                                            years_experience,
                                            bio,
                                            agency_id,
                                            employment_type,
                                            is_verified
                                        )
                                        VALUES (?, ?, ?, ?, ?, ?, ?, 'Agency', 0)
                                    `;

                  connection.query(
                    technicianSql,
                    [
                      technicianId,
                      userId,
                      technicianData.category_id,
                      technicianData.location,
                      technicianData.years_experience,
                      technicianData.bio,
                      technicianData.agency_id,
                    ],
                    (technicianError) => {
                      if (technicianError) {
                        return handleError(technicianError);
                      }

                      // 5. Commit transaction
                      connection.commit((commitError) => {
                        if (commitError) {
                          return handleError(commitError);
                        }

                        connection.release();

                        return callback(null, {
                          insertId: technicianId,
                          technician_id: technicianId,
                          user_id: userId,
                          message: "Technician created successfully.",
                        });
                      });
                    },
                  );
                },
              );
            },
          );
        },
      );
    });
  });
};

/*
|--------------------------------------------------------------------------
| Get All Agency Technicians
|--------------------------------------------------------------------------
*/

const getAgencyTechnicians = (agencyId, callback) => {
  const sql = `
        SELECT
            tp.technician_id,
            u.full_name,
            u.email,
            u.phone,
            tp.category_id,
            c.category_name,
            tp.location,
            tp.years_experience,
            tp.bio,
            tp.is_verified
        FROM technician_profiles tp
        JOIN users u
            ON tp.user_id = u.user_id
        LEFT JOIN categories c
            ON tp.category_id = c.category_id
        WHERE tp.agency_id = ?
    `;

  db.query(sql, [agencyId], callback);
};

/*
|--------------------------------------------------------------------------
| Get Agency Specialisations
|--------------------------------------------------------------------------
*/

const getAgencySpecialisations = (agencyId, callback) => {
  const sql = `
    SELECT DISTINCT
      c.category_id,
      c.category_name
    FROM technician_profiles tp
    INNER JOIN categories c
      ON tp.category_id = c.category_id
    WHERE tp.agency_id = ?
      AND tp.employment_type = 'Agency'
      AND tp.is_verified = 1
    ORDER BY c.category_name ASC
  `;

  db.query(sql, [agencyId], callback);
};

/*
|--------------------------------------------------------------------------
| Get Verified Agency Technicians By Category
|--------------------------------------------------------------------------
*/

const getAgencyTechniciansByCategory = (agencyId, categoryId, callback) => {
  const sql = `
    SELECT
      tp.technician_id,
      tp.user_id,
      u.full_name,
      tp.category_id,
      c.category_name,
      tp.location,
      tp.years_experience,
      tp.bio,
      tp.is_verified
    FROM technician_profiles tp
    INNER JOIN users u
      ON tp.user_id = u.user_id
    INNER JOIN categories c
      ON tp.category_id = c.category_id
    WHERE tp.agency_id = ?
      AND tp.category_id = ?
      AND tp.employment_type = 'Agency'
      AND tp.is_verified = 1
    ORDER BY u.full_name ASC
  `;

  db.query(sql, [agencyId, categoryId], callback);
};

/*
|--------------------------------------------------------------------------
| Get One Technician
|--------------------------------------------------------------------------
*/

const getTechnicianById = (technicianId, callback) => {
  const sql = `
        SELECT
            tp.*,
            u.full_name,
            u.email,
            u.phone,
            c.category_name
        FROM technician_profiles tp
        JOIN users u
            ON tp.user_id = u.user_id
        LEFT JOIN categories c
            ON tp.category_id = c.category_id
        WHERE tp.technician_id = ?
    `;

  db.query(sql, [technicianId], callback);
};

/*
|--------------------------------------------------------------------------
| Update Technician
|--------------------------------------------------------------------------
*/

const updateTechnician = (technicianId, data, callback) => {
  const sql = `
        UPDATE technician_profiles
        SET
            category_id = ?,
            location = ?,
            years_experience = ?,
            bio = ?
        WHERE technician_id = ?
    `;

  db.query(
    sql,
    [
      data.category_id,
      data.location,
      data.years_experience,
      data.bio,
      technicianId,
    ],
    callback,
  );
};

/*
|--------------------------------------------------------------------------
| Delete Technician
|--------------------------------------------------------------------------
*/

const deleteTechnician = (technicianId, callback) => {
  // Get a dedicated connection from the pool
  db.getConnection((connectionError, connection) => {
    if (connectionError) {
      return callback(connectionError);
    }

    // Begin transaction on the dedicated connection
    connection.beginTransaction((transactionError) => {
      if (transactionError) {
        connection.release();
        return callback(transactionError);
      }

      // Helper to rollback and release the connection
      const handleError = (error) => {
        connection.rollback(() => {
          connection.release();
          callback(error);
        });
      };

      /*
       * Find the user account belonging to the technician
       */
      const findUserSql = `
        SELECT user_id
        FROM technician_profiles
        WHERE technician_id = ?
      `;

      connection.query(findUserSql, [technicianId], (findError, results) => {
        if (findError) {
          return handleError(findError);
        }

        if (results.length === 0) {
          return handleError({
            code: "TECHNICIAN_NOT_FOUND",
            message: "Technician not found.",
          });
        }

        const userId = results[0].user_id;

        /*
         * Delete technician profile
         */
        const deleteProfileSql = `
            DELETE FROM technician_profiles
            WHERE technician_id = ?
          `;

        connection.query(deleteProfileSql, [technicianId], (profileError) => {
          if (profileError) {
            return handleError(profileError);
          }

          /*
           * Delete associated user account
           */
          const deleteUserSql = `
                DELETE FROM users
                WHERE user_id = ?
              `;

          connection.query(deleteUserSql, [userId], (userError) => {
            if (userError) {
              return handleError(userError);
            }

            /*
             * Commit transaction
             */
            connection.commit((commitError) => {
              if (commitError) {
                return handleError(commitError);
              }

              connection.release();

              callback(null, {
                message: "Technician and user account deleted successfully.",
              });
            });
          });
        });
      });
    });
  });
};

/*
|--------------------------------------------------------------------------
| Export Functions
|--------------------------------------------------------------------------
*/

module.exports = {
  createTechnician,
  getAgencyTechnicians,
  getAgencySpecialisations,
  getAgencyTechniciansByCategory,
  getTechnicianById,
  updateTechnician,
  deleteTechnician,
};
