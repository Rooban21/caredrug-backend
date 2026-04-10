"use strict";

const jwt        = require("jsonwebtoken");
const path       = require("path");
const passport   = require("passport");
const bcrypt     = require("bcrypt");
const nodemailer = require("nodemailer");
const hbs        = require("nodemailer-express-handlebars");
const env        = require("dotenv");

env.config();

const MODELS            = require("../models");
const UserModel         = MODELS.users;
const NotificationModel = MODELS.notifications;
const CategoryModel = MODELS.category;
const ProductModel = MODELS.products;
const BannerModel      = MODELS.banners;
const BrandModel      = MODELS.brands;
const CategoryAdsModel    = MODELS.categoryads;
const BlogModel      = MODELS.blogs;

const { Op } = require('sequelize');



// ─────────────────────────────────────────────────────────────────────────────
// Nodemailer Setup
// ─────────────────────────────────────────────────────────────────────────────

const transporter = nodemailer.createTransport({
    host:   "smtp.gmail.com",
    port:   465,
    secure: true,
    auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
    },
    tls: { rejectUnauthorized: false },
});

transporter.verify((error) => {
    if (error) console.error("SMTP Connection Error:", error);
    else       console.log("SMTP server is ready to take messages");
});

transporter.use(
    "compile",
    hbs({
        viewEngine: { defaultLayout: false },
        viewPath:   path.join(__dirname, "views/"),
        extName:    ".hbs",
    })
);




// ─────────────────────────────────────────────────────────────────────────────
// Mail Helpers
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Send registration verification email.
 */
const sendEmailRegister = async (userEmail, userFirstname, token) => {
    const verificationLink = `${process.env.URL}auth/verify-email?token=${token}`;

    const mailOptions = {
        from:     `"Indian Meds" <${process.env.SMTP_USER}>`,
        to:       userEmail,
        subject:  "E-commerce Website - Registration Successful",
        template: "emailRegistered",
        context: {
            firstname:        userFirstname,
            verificationLink: verificationLink,
        },
    };

    try {
        const info = await transporter.sendMail(mailOptions);
        console.log("Verification email sent:", info.messageId);
        return { status: 1, message: "Email sent successfully", info };
    } catch (err) {
        console.error("Error sending registration email:", err);
        return { status: 0, message: "Email sending failed", error: err.message };
    }
};


/**
 * Send password reset email.
 */
const sendEmailForgotPassword = async (userEmail, userFirstname, token) => {
    const resetLink = `${process.env.URL}reset-password?token=${token}`;

    const mailOptions = {
        from:     `"Indian Meds" <${process.env.SMTP_USER}>`,
        to:       userEmail,
        subject:  "E-commerce Website - Password Reset Request",
        template: "emailForgotPassword",
        context: {
            firstname: userFirstname,
            resetLink: resetLink,
        },
    };

    try {
        const info = await transporter.sendMail(mailOptions);
        console.log("Password reset email sent:", info.messageId);
        return { status: 1, message: "Password reset email sent", info };
    } catch (err) {
        console.error("Error sending password reset email:", err);
        return { status: 0, message: "Email sending failed", error: err.message };
    }
};




// ─────────────────────────────────────────────────────────────────────────────
// Controllers
// ─────────────────────────────────────────────────────────────────────────────

/**
 * POST /register
 * Registers a new user, sends verification email, creates admin notification.
 */
const register = async (req, res, next) => {
    passport.authenticate("local-signup", async (err, user, info) => {
        if (err)   return res.status(200).json({ status: 0, message: err.message });
        if (!user) return res.status(200).json({ status: 0, message: info?.message || info });

        try {
            const userJson = user.toJSON();

            const token = jwt.sign(
                { id: user.id, email: user.email, firstname: user.firstname },
                process.env.SECRET_KEY,
                { expiresIn: "1d" }
            );

            const emailResult = await sendEmailRegister(userJson.email, userJson.firstname, token);

            // Admin notification
            try {
                const fullName = `${userJson.firstname || ""} ${userJson.lastname || ""}`.trim();
                await NotificationModel.create({
                    message:    `New user registered: ${fullName} (${userJson.email}).`,
                    isRead:     0,
                    product_id: null,
                    seller_id:  null,
                });
            } catch (e) {
                console.error("Failed to create notification:", e.message);
            }

            return res.status(200).json({
                status: 1,
                message: "Registration Successful",
                user: {
                    id:        userJson.id,
                    email:     userJson.email,
                    firstname: userJson.firstname,
                    lastname:  userJson.lastname,
                    token,
                },
                emailResult,
            });
        } catch (error) {
            console.error("Registration error:", error);
            return res.status(200).json({ status: 0, message: "Error completing registration", error: error.message });
        }
    })(req, res, next);
};


/**
 * POST /login
 * Authenticates a user and returns a JWT.
 */
const login = async (req, res, next) => {
    passport.authenticate("local-login", async (err, user, info) => {
        console.log("Authentication callback invoked");
        console.log("Error:", err);
        console.log("User:", user);
        console.log("Info:", info);

        if (err)   return res.status(200).json({ status: 0, message: err.message });
        if (!user) return res.status(200).json({ status: 0, message: info.message });

        user = user.toJSON();

        if (user.status == 0) {
            return res.status(200).json({ status: 2, message: "Your profile is Inactive, Please contact administrator" });
        }

        if (user.is_verified !== 1 && user.is_verified !== true) {
            return res.status(200).json({ status: 2, message: "Email Verification is Pending, Please check your mail and verify your account to continue." });
        }

        // Clean up sensitive fields
        delete user.status;
        delete user.insertion;
        delete user.role;
        delete user.otp;
        delete user.password;
        delete user.address;
        delete user.verification_token;
        delete user.postalcode;
        delete user.city;
        delete user.state;
        delete user.country;
        delete user.updatedAt;
        delete user.createdAt;
        delete user.is_verified;
        delete user.is_admin;
        delete user.is_favorite;

        const token = jwt.sign(
            {
                email:     user.email,
                id:        user.id,
                firstname: user.firstname,
                lastname:  user.lastname,
            },
            process.env.SECRET_KEY,
            { expiresIn: "1d" }
        );

        user.token = token;

        return res.status(200).json({ status: 1, message: "Login successful", user });
    })(req, res, next);
};


/**
 * GET /verify-email?token=...
 * Verifies a user's email address via the JWT token sent during registration.
 */
const verifyEmail = async (req, res) => {
    const { token } = req.query;

    if (!token) {
        return res.status(400).json({ status: 0, message: "Verification token is required." });
    }

    try {
        const decoded = jwt.verify(token, process.env.SECRET_KEY);
        const user    = await UserModel.findByPk(decoded.id);

        if (!user) {
            return res.status(200).json({ status: 0, message: "User not found." });
        }

        if (user.is_verified) {
            return res.status(200).json({ status: 0, message: "Email already verified." });
        }

        user.is_verified = 1;
        await user.save();

        return res.status(200).render("emailverified", { status: 1, message: "Email verified successfully.", frontendUrl: process.env.FRONTEND_URL, });
    } catch (error) {
        console.error("Error verifying email:", error);
        if (error.name === "TokenExpiredError") {
            return res.status(200).json({ status: 0, message: "Verification link has expired. Please request a new one." });
        }
        return res.status(500).json({ status: 0, message: "Internal server error.", error: error.message });
    }
};


/**
 * POST /resend-verification
 * Resends the email verification link.
 */
const resendVerificationEmail = async (req, res) => {
    const { email } = req.body;

    if (!email) {
        return res.status(400).json({ status: 0, message: "Email is required." });
    }

    try {
        const user = await UserModel.findOne({ where: { email } });

        if (!user) {
            return res.status(200).json({ status: 0, message: "No account found with this email." });
        }

        if (user.is_verified) {
            return res.status(200).json({ status: 0, message: "Email already verified." });
        }

        const verificationToken = jwt.sign(
            { id: user.id },
            process.env.SECRET_KEY,
            { expiresIn: "1h" }
        );

        await sendEmailRegister(user.email, user.firstname, verificationToken);

        return res.status(200).json({ status: 1, message: "Verification email resent successfully." });
    } catch (error) {
        console.error("Error resending verification email:", error);
        return res.status(500).json({ status: 0, message: "Internal server error.", error: error.message });
    }
};


/**
 * POST /forgot-password
 * Sends a password reset email to the user.
 */
const forgotPassword = async (req, res) => {
    const { email } = req.body;

    if (!email) {
        return res.status(400).json({ status: 0, message: "Email is required." });
    }

    try {
        const user = await UserModel.findOne({ where: { email } });

        // Always return success to prevent email enumeration
        if (!user) {
            return res.status(200).json({ status: 1, message: "If that email is registered, a reset link has been sent." });
        }

        const resetToken = jwt.sign(
            { id: user.id },
            process.env.SECRET_KEY,
            { expiresIn: "1h" }
        );

        await sendEmailForgotPassword(user.email, user.firstname, resetToken);

        return res.status(200).json({ status: 1, message: "Password reset email sent successfully." });
    } catch (error) {
        console.error("Forgot password error:", error);
        return res.status(500).json({ status: 0, message: "Internal server error.", error: error.message });
    }
};


/**
 * POST /reset-password
 * Resets the user's password using a valid JWT reset token.
 */
const resetPassword = async (req, res) => {
    const { token, newPassword } = req.body;

    if (!token || !newPassword) {
        return res.status(400).json({ status: 0, message: "Token and new password are required." });
    }

    const strongPassword = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;
    if (!strongPassword.test(newPassword)) {
        return res.status(200).json({
            status: 0,
            message: "Password must be at least 8 characters and include uppercase, lowercase, number, and special character.",
        });
    }

    try {
        const decoded = jwt.verify(token, process.env.SECRET_KEY);
        const user    = await UserModel.findByPk(decoded.id);

        if (!user) {
            return res.status(200).json({ status: 0, message: "Invalid or expired reset token." });
        }

        user.password = await bcrypt.hash(newPassword, 10);
        await user.save();

        return res.status(200).json({ status: 1, message: "Password reset successfully." });
    } catch (error) {
        console.error("Reset password error:", error);
        if (error.name === "TokenExpiredError") {
            return res.status(200).json({ status: 0, message: "Reset link has expired. Please request a new one." });
        }
        return res.status(500).json({ status: 0, message: "Internal server error.", error: error.message });
    }
};





//  header page 


const getPublicCategories = async (req, res) => {
  try {

    const categories = await CategoryModel.findAll({
      where: { status: 1, level: 1 },
      order: [['name', 'ASC']],
      attributes: ['id', 'name', 'slug', 'path', 'thumbnail'],
      include: [
        {
          model: CategoryModel,
          as: 'subCategories',
          required: false,
          where: { status: 1 },
          attributes: ['id', 'name', 'slug', 'path', 'thumbnail'],
          include: [
            {
              model: CategoryModel,
              as: 'subCategories',
              required: false,
              where: { status: 1 },
              attributes: ['id', 'name', 'slug', 'path', 'thumbnail'],
            }
          ]
        }
      ]
    });

    const finalData = [];

    for (let category of categories) {

      let allCategoryIds = [];

      // level 2
      const level2 = category.subCategories || [];

      for (let sub of level2) {
        allCategoryIds.push(sub.id);

        // level 3
        if (sub.subCategories && sub.subCategories.length > 0) {
          const level3Ids = sub.subCategories.map(s => s.id);
          allCategoryIds.push(...level3Ids);
        }
      }

      let products = [];

      if (allCategoryIds.length > 0) {
        products = await ProductModel.findAll({
          where: {
            category_id: {
              [Op.in]: allCategoryIds
            },
            status: 1
          },
          order: [['createdAt', 'DESC']],
          limit: 2,
          attributes: ['id', 'name', 'route', 'path', 'mainimage', 'code', 'createdAt']
        });
      }

      finalData.push({
        ...category.toJSON(),
        products
      });
    }

    return res.status(200).json({
      status: 1,
      data: finalData
    });

  } catch (err) {
    console.error('getPublicCategories:', err);
    return res.status(500).json({
      status: 0,
      message: 'Server error',
      error: err.message
    });
  }
};




const getAllBanners = async (req, res) => {
  try {

    const banners = await BannerModel.findAll({
      where: { status: 1 },
      order: [['createdAt', 'ASC']],
    });

    return res.status(200).json({
      status: 1,
      count: banners.length, // ✅ useful for frontend
      data: banners
    });

  } catch (err) {
    console.error('getAllBanners:', err);

    return res.status(500).json({
      status: 0,
      message: 'Failed to fetch banners',
      error: err.message
    });
  }
};



const getAllBrands = async (req, res) => {
  try {

    const brands = await BrandModel.findAll({
      where: { status: 1 },
      order: [['createdAt', 'ASC']],
    });

    return res.status(200).json({
      status: 1,
      count: brands.length, // ✅ useful for frontend
      data: brands
    });

  } catch (err) {
    console.error('getAllbrands:', err);

    return res.status(500).json({
      status: 0,
      message: 'Failed to fetch brands',
      error: err.message
    });
  }
};



const getAllCategoryAds = async (req, res) => {
  try {

    const categoryAds = await CategoryAdsModel.findAll({
      where: { status: 1 },
      order: [['createdAt', 'ASC']],
    });

    return res.status(200).json({
      status: 1,
      count: categoryAds.length, // ✅ useful for frontend
      data: categoryAds
    });

  } catch (err) {
    console.error('categoryAds:', err);

    return res.status(500).json({
      status: 0,
      message: 'Failed to fetch categoryAds',
      error: err.message
    });
  }
};




const getHomePageProducts = async (req, res) => {
  try {

    const Latest = await ProductModel.findAll({
      where: { newarrival: 1 },
      order: [['createdAt', 'ASC']],
    });

    const Best = await ProductModel.findAll({
      where: { bestselling: 1 },
      order: [['createdAt', 'ASC']],
    });

    const Most = await ProductModel.findAll({
      where: { toppicks: 1 },
      order: [['createdAt', 'ASC']],
    });



    return res.status(200).json({
      status: 1,
      data: {
        Latest, Best , Most
      }
    });

  } catch (err) {
    console.error('getHomePageProducts:', err);

    return res.status(500).json({
      status: 0,
      message: 'Failed to fetch getHomePageProducts',
      error: err.message
    });
  }
};




const getHomeBlogs = async (req, res) => {
  try {

    const blogs = await BlogModel.findAll({
      where: { status: 1 },
      order: [['createdAt', 'DESC']],
      limit : 3
    });


    return res.status(200).json({
      status: 1,
      data: blogs
    });

  } catch (err) {
    console.error('get Blogs:', err);

    return res.status(500).json({
      status: 0,
      message: 'Failed to fetch get Blogs',
      error: err.message
    });
  }
};




// ─────────────────────────────────────────────────────────────────────────────
// Exports
// ─────────────────────────────────────────────────────────────────────────────

module.exports = {
    register,
    login,
    verifyEmail,
    resendVerificationEmail,
    forgotPassword,
    resetPassword,

    getPublicCategories,
    getAllBanners,
    getAllBrands,
    getAllCategoryAds,


    getHomePageProducts,   // wish list part pending 

    getHomeBlogs

}; 