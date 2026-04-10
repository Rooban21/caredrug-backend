"use strict";

const jwt        = require("jsonwebtoken");
const path       = require("path");
const passport   = require("passport");
const bcrypt     = require("bcrypt");
const nodemailer = require("nodemailer");
const hbs        = require("nodemailer-express-handlebars");
const multer     = require("multer");
const Sequelize  = require("sequelize");
const env        = require("dotenv");

env.config();

const MODELS           = require("../models");
const appUtil          = require("../apputil");

const Op               = Sequelize.Op;
const UserModel        = MODELS.users;
const EmployeeModel    = MODELS.employee;
const BannerModel      = MODELS.banners;
const BrandModel      = MODELS.brands;
const BlogModel      = MODELS.blogs;
const TestimonialModel = MODELS.testimonials;
const SettingsModel    = MODELS.settings;
const CategoryAdsModel    = MODELS.categoryads;
const CategoryModel    = MODELS.category;
const heroCarouselAds    = MODELS.herocarouselads;
const ProductModel = MODELS.products;
const ProductTypeModel = MODELS.producttypes;
const ProductImageModel = MODELS.productsImg;


// ─── Constants ────────────────────────────────────────────────────────────────

const strongPassword =
    /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;

const ROLE_MODEL = {
    USER:     UserModel,
    EMPLOYEE: EmployeeModel,
};

const IMAGE_FILTER = (req, file, cb) => {
    const allowed = /jpeg|jpg|png|gif|webp/;
    allowed.test(path.extname(file.originalname).toLowerCase())
        ? cb(null, true)
        : cb("Invalid file format");
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

const isInactive = (account) => Number(account.status) === 0;

const getAnyAdminFromToken = async (authHeader) =>
    await appUtil.getEmployeeFromToken(authHeader) || null;

const getMainAdminFromToken = async (authHeader) => {
    const emp = await appUtil.getEmployeeFromToken(authHeader);
    if (!emp || Number(emp.is_admin) !== 1) return null;
    return emp;
};

const hasPermission = (employee, key) => {
    if (!employee) return false;
    if (Number(employee.is_admin) === 1) return true;
    let p = employee.permissions || employee.permission || {};
    if (typeof p === "string") {
        try { p = JSON.parse(p); } catch { p = {}; }
    }
    return p?.[key] === true;
};

// Shared auth check for banner/testimonial routes
const requireActor = async (req, res) => {
    const auth = req.headers.authorization;
    if (!auth) { res.status(401).json({ status: 0, message: "Unauthorized" }); return null; }
    const actor = await appUtil.getActorFromToken(auth);
    if (!actor) { res.status(403).json({ status: 0, message: "Invalid token" }); return null; }
    return actor;
};

// Shared audit includes for banner/testimonial queries
const auditIncludes = [
    { model: EmployeeModel, as: "createdBy", attributes: ["id", "firstname", "email"], required: false },
    { model: EmployeeModel, as: "updatedBy", attributes: ["id", "firstname", "email"], required: false },
];

// ─── Nodemailer ───────────────────────────────────────────────────────────────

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

// Fire-and-forget mail helper
const sendMail = (options) => transporter.sendMail(options, () => {});

// ─── Multer ───────────────────────────────────────────────────────────────────

const createStorage = (folder) =>
    multer.diskStorage({
        destination: (req, file, cb) => cb(null, `public/${folder}`),
        filename:    (req, file, cb) =>
            cb(null, `${file.fieldname}-${Date.now()}${path.extname(file.originalname)}`),
    });

const storage        = createStorage("home");
const blogStorage    = createStorage("blog");
const userStorage    = createStorage("user");
const productStorage = createStorage("product");
const importStorage  = createStorage("import");



const productUpload = multer({ storage: productStorage, fileFilter: IMAGE_FILTER }).fields([
    { name: "mainimage", maxCount: 1  },
    { name: "images",    maxCount: 20 },
]);



// ─── Admin Login ──────────────────────────────────────────────────────────────

const adminLogin = (req, res, next) => {
    passport.authenticate("local-login-admin", (err, user, info) => {
        if (err) return next(err);

        if (!user) {
            return res.status(401).json({
                status:  0,
                message: info?.message || "Unauthorized access",
            });
        }

        const u = user.toJSON();

        const payload = {
            id:        u.id,
            loginType: "EMPLOYEE",
            is_admin:  u.is_admin ?? null,
            role:      u.role    ?? null,
            email:     u.email   ?? null,
        };

        const token = jwt.sign(payload, process.env.SECRET_KEY, { expiresIn: "7d" });

        delete u.password;
        delete u.passwordText;

        return res.json({ status: 1, message: "Login success", user: u, token });
    })(req, res, next);
};

// ─── Employees ────────────────────────────────────────────────────────────────

const listEmployees = async (req, res) => {
    try {
        const auth = req.headers.authorization;
        if (!auth) return res.status(401).json({ status: 0, message: "Unauthorized" });

        const me = await getAnyAdminFromToken(auth);
        if (!me) return res.status(403).json({ status: 0, message: "Invalid token" });

        if (!hasPermission(me, "employees")) {
            return res.status(403).json({ status: 0, message: "Access denied" });
        }

        const { limit = 10, offset = 0, status = null, name = "" } = req.body || {};

        const where = {};
        if (status !== null && status !== undefined && status !== "null") {
            where.status = Number(status);
        }
        if (name?.trim()) {
            const q = name.trim();
            where[Op.or] = [
                { firstname: { [Op.like]: `%${q}%` } },
                { lastname:  { [Op.like]: `%${q}%` } },
                { email:     { [Op.like]: `%${q}%` } },
                { phone:     { [Op.like]: `%${q}%` } },
            ];
        }

        const pageLimit  = parseInt(limit);
        const pageOffset = parseInt(offset);

        const { rows, count } = await EmployeeModel.findAndCountAll({
            where,
            order:      [["id", "DESC"]],
            limit:      pageLimit,
            offset:     pageOffset,
            attributes: { exclude: ["password"] },
        });

        const data = rows.map((item, index) => ({
            ...item.toJSON(),
            sno: pageOffset + index + 1,
        }));

        return res.json({ status: 1, message: "Employees fetched successfully", count, data });
    } catch (err) {
        console.error("listEmployees:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

const createEmployee = async (req, res) => {
    try {
        const auth = req.headers.authorization;
        if (!auth) return res.status(401).json({ status: 0, message: "Unauthorized" });

        const admin = await getMainAdminFromToken(auth);
        if (!admin) return res.status(403).json({ status: 0, message: "Only main admin allowed" });

        multer({ storage: userStorage }).single("image")(req, res, async (uploadErr) => {
            if (uploadErr) return res.status(400).json({ status: 0, message: uploadErr.message || "Upload error" });

            const {
                firstname, lastname, email, phone, password,
                role, status = 1, is_admin = 0, permissions = "{}",
            } = req.body || {};

            if (!email || !password) {
                return res.status(400).json({ status: 0, message: "Email and password required" });
            }

            const exists = await EmployeeModel.findOne({ where: { email } });
            if (exists) return res.status(409).json({ status: 0, message: "Email already exists" });

            let parsedPermissions = {};
            try {
                parsedPermissions = typeof permissions === "string"
                    ? JSON.parse(permissions) : (permissions || {});
            } catch { parsedPermissions = {}; }

            const created = await EmployeeModel.create({
                firstname, lastname, email, phone, role,
                status:      Number(status),
                is_admin:    Number(is_admin),
                permissions: parsedPermissions,
                image:       req.file?.filename || null,
                password:    await bcrypt.hash(password, 10),
            });

            const out = created.toJSON();
            delete out.password;

            return res.json({ status: 1, message: "Employee created successfully", data: out });
        });
    } catch (err) {
        console.error("createEmployee:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

const updateEmployee = async (req, res) => {
    try {
        const auth = req.headers.authorization;
        if (!auth) return res.status(401).json({ status: 0, message: "Unauthorized" });

        const admin = await getMainAdminFromToken(auth);
        if (!admin) return res.status(403).json({ status: 0, message: "Only main admin allowed" });

        multer({ storage: userStorage }).single("image")(req, res, async (uploadErr) => {
            if (uploadErr) return res.status(400).json({ status: 0, message: uploadErr.message || "Upload error" });

            const { id } = req.body || {};
            if (!id) return res.status(400).json({ status: 0, message: "Employee id required" });

            const emp = await EmployeeModel.findByPk(id);
            if (!emp) return res.status(400).json({ status: 0, message: "Employee not found" });

            let parsedPermissions = emp.permissions || {};
            if (req.body.permissions !== undefined) {
                try {
                    parsedPermissions = typeof req.body.permissions === "string"
                        ? JSON.parse(req.body.permissions) : (req.body.permissions || {});
                } catch { parsedPermissions = {}; }
            }

            const data = {
                firstname:   req.body.firstname ?? emp.firstname,
                lastname:    req.body.lastname  ?? emp.lastname,
                phone:       req.body.phone     ?? emp.phone,
                role:        req.body.role      ?? emp.role,
                status:      req.body.status   !== undefined ? Number(req.body.status)   : emp.status,
                is_admin:    req.body.is_admin  !== undefined ? Number(req.body.is_admin) : emp.is_admin,
                permissions: parsedPermissions,
            };

            if (req.file?.filename) data.image    = req.file.filename;
            if (req.body.password)  data.password = await bcrypt.hash(req.body.password, 10);

            await emp.update(data);

            const out = emp.toJSON();
            delete out.password;

            return res.json({ status: 1, message: "Employee updated successfully", data: out });
        });
    } catch (err) {
        console.error("updateEmployee:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

const deleteEmployee = async (req, res) => {
    try {
        const auth = req.headers.authorization;
        if (!auth) return res.status(401).json({ status: 0, message: "Unauthorized" });

        const admin = await getMainAdminFromToken(auth);
        if (!admin) return res.status(403).json({ status: 0, message: "Only main admin allowed" });

        const emp = await EmployeeModel.findByPk(req.params.id);
        if (!emp) return res.status(400).json({ status: 0, message: "Employee not found" });

        if (Number(emp.is_admin) === 1) {
            return res.status(403).json({ status: 0, message: "Main admin cannot be deleted" });
        }

        await emp.destroy();
        return res.json({ status: 1, message: "Employee deleted successfully" });
    } catch (err) {
        console.error("deleteEmployee:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// ─── Password ─────────────────────────────────────────────────────────────────

const sendPasswordResetEmail = async (req, res) => {
    try {
        const email = (req.body.email || "").trim().toLowerCase();

        let account = null;
        let role    = null;

        const emp = await EmployeeModel.findOne({ where: { email } });
        if (emp) { account = emp; role = "EMPLOYEE"; }

        if (!account) {
            const user = await UserModel.findOne({ where: { email } });
            if (user) { account = user; role = "USER"; }
        }

        if (!account) {
            return res.status(400).json({ status: 0, message: "No account found with this email address." });
        }

        const token = jwt.sign(
            { id: account.id, role, email: account.email },
            process.env.SECRET_KEY,
            { expiresIn: "1h" }
        );

        const resetUrl = `${process.env.ADMIN_URL || "https://admin.caredrug.co.zm"}/reset-password?token=${encodeURIComponent(token)}`;

        const info = await transporter.sendMail({
            from:     `"CareDrug." <${process.env.SMTP_USER}>`,
            to:       account.email,
            subject:  "CareDrug. - Password Reset",
            template: "forgetPassword",
            context:  { firstname: account.firstname || account.name || "User", resetUrl, token, role },
        });

        return res.status(200).json({
            status:  1,
            message: "Password reset link has been sent to your email.",
            mail:    { messageId: info.messageId, accepted: info.accepted, rejected: info.rejected },
        });
    } catch (err) {
        console.error("sendPasswordResetEmail:", err);
        return res.status(500).json({ status: 0, message: err.message });
    }
};

const resetPassword = async (req, res) => {
    try {
        const token    = req.body.token    || req.query.token;
        const password = req.body.password;

        if (!token)    return res.status(200).json({ status: 0, message: "Token is required" });
        if (!password) return res.status(200).json({ status: 0, message: "Password is required" });

        let decoded;
        try { decoded = jwt.verify(token, process.env.SECRET_KEY); }
        catch { return res.status(200).json({ status: 0, message: "Token expired or invalid" }); }

        const Model = ROLE_MODEL[decoded.role];
        if (!Model) return res.status(200).json({ status: 0, message: "Invalid account role" });

        const account = await Model.findByPk(decoded.id);
        if (!account) return res.status(200).json({ status: 0, message: "Account not found" });

        if (isInactive(account)) {
            return res.status(200).json({ status: 0, message: "Your profile is Inactive, Please contact administrator" });
        }

        if (!strongPassword.test(password)) {
            return res.status(200).json({ status: 0, message: "Password must be at least 8 characters, include uppercase, lowercase, digit, and special character." });
        }

        if (bcrypt.compareSync(password, account.password)) {
            return res.status(200).json({ status: 0, message: "New password cannot be the same as old password" });
        }

        account.password = bcrypt.hashSync(password, bcrypt.genSaltSync(10));
        await account.save();

        sendMail({
            from:     `"CareDrug." <${process.env.SMTP_USER}>`,
            to:       account.email,
            subject:  "CareDrug. - Password Changed Successfully",
            template: "passChanged",
            context:  { firstname: account.firstname || account.name || "User", email: account.email, role: decoded.role },
        });

        return res.status(200).json({ status: 1, message: "Password changed successfully." });
    } catch (err) {
        console.error("resetPassword:", err);
        return res.status(200).json({ status: 0, message: err.message });
    }
};

const passwordChange = async (req, res) => {
    try {
        const auth = req.headers.authorization || "";
        if (!auth) return res.status(401).json({ status: 0, message: "Unauthorized" });

        const actor = await appUtil.getActorFromToken(auth);
        if (!actor?.user) return res.status(403).json({ status: 0, message: "Invalid token" });

        const Model = ROLE_MODEL[actor.type];
        if (!Model) return res.status(400).json({ status: 0, message: "Invalid role" });

        const account = await Model.findByPk(actor.user.id);
        if (!account) return res.status(200).json({ status: 0, message: "Account not found" });

        if (isInactive(account)) {
            return res.status(200).json({ status: 0, message: "Your profile is Inactive, Please contact administrator" });
        }

        const { old_password, new_password } = req.body || {};
        if (!old_password || !new_password) {
            return res.status(200).json({ status: 0, message: "Old and new password are required" });
        }

        if (!strongPassword.test(new_password)) {
            return res.status(200).json({ status: 0, message: "Password must be at least 8 characters, include uppercase, lowercase, digit, and special character." });
        }

        if (!await bcrypt.compare(old_password, account.password)) {
            return res.status(200).json({ status: 0, message: "Old password is incorrect" });
        }

        if (await bcrypt.compare(new_password, account.password)) {
            return res.status(200).json({ status: 0, message: "New password cannot be the same as old password" });
        }

        account.password = await bcrypt.hash(new_password, 10);
        await account.save();

        sendMail({
            from:     `"CareDrug." <${process.env.SMTP_USER}>`,
            to:       account.email,
            subject:  "CareDrug. - Password Changed Successfully",
            template: "passChanged",
            context:  { firstname: account.firstname || account.name || "User", email: account.email, role: actor.type },
        });

        return res.status(200).json({ status: 1, message: "Password changed successfully." });
    } catch (err) {
        console.error("passwordChange:", err);
        return res.status(200).json({ status: 0, message: err.message });
    }
};

// ─── Banners ──────────────────────────────────────────────────────────────────

const getBanners = async (req, res) => {
    const actor = await requireActor(req, res);
    if (!actor) return;

    try {
        const where = {};
        if (req.body.status != null) where.status = req.body.status;

        const result = await BannerModel.findAll({
            where,
            order:   [["createdAt", "DESC"]],
            include: auditIncludes,
        });

        return res.json({ status: 1, message: "Banners fetched successfully", data: result });
    } catch (err) {
        console.error("getBanners:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

const createBanner = async (req, res) => {
    const actor = await requireActor(req, res);
    if (!actor) return;

    multer({ storage, fileFilter: IMAGE_FILTER })
        .fields([{ name: "image", maxCount: 2 }])(req, res, async (err) => {
        if (err) return res.status(500).json({ status: 0, message: err });

        try {
            const banner = await BannerModel.create({
                ...req.body,
                image:         req.files?.image?.[0]?.filename || req.body.image,
                status:        1,
                created_by_id: actor.user.id,
                updated_by_id: actor.user.id,
            });

            return res.json({ status: 1, message: "Banner created successfully", data: banner });
        } catch (error) {
            console.error("createBanner:", error);
            return res.status(500).json({ status: 0, message: "Server error", error: error.message });
        }
    });
};

const updateBanner = async (req, res) => {
    const actor = await requireActor(req, res);
    if (!actor) return;

    multer({ storage }).fields([{ name: "image", maxCount: 2 }])(req, res, async (err) => {
        if (err) return res.status(500).json({ status: 0, message: err });

        try {
            const banner = await BannerModel.findByPk(req.body.id);
            if (!banner) return res.status(400).json({ status: 0, message: "Banner not found" });

            delete req.body.created_by_id;

            const updated = await banner.update({
                ...req.body,
                image:         req.files?.image?.[0]?.filename || banner.image,
                updated_by_id: actor.user.id,
            });

            return res.json({ status: 1, message: "Banner updated successfully", data: updated });
        } catch (error) {
            console.error("updateBanner:", error);
            return res.status(500).json({ status: 0, message: "Server error", error: error.message });
        }
    });
};

const deleteBanner = async (req, res) => {
    const actor = await requireActor(req, res);
    if (!actor) return;

    try {
        const banner = await BannerModel.findByPk(req.params.id);
        if (!banner) return res.status(400).json({ status: 0, message: "Banner not found" });

        await banner.destroy();
        return res.json({ status: 1, message: "Banner deleted successfully" });
    } catch (err) {
        console.error("deleteBanner:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// ─── Testimonials ─────────────────────────────────────────────────────────────

const getTestimonial = async (req, res) => {
    const actor = await requireActor(req, res);
    if (!actor) return;

    try {
        const where = {};
        if (req.body.status != null) where.status = req.body.status;
        if (req.body.type)           where.type   = req.body.type;

        const result = await TestimonialModel.findAll({
            where,
            order:   [["createdAt", "DESC"]],
            include: auditIncludes,
        });

        return res.status(200).json({ status: 1, message: "Testimonials fetched successfully", data: result });
    } catch (err) {
        console.error("getTestimonial:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

const createTestimonial = async (req, res) => {
    const actor = await requireActor(req, res);
    if (!actor) return;

    multer({ storage, fileFilter: IMAGE_FILTER })
        .fields([{ name: "image", maxCount: 1 }])(req, res, async (err) => {
        if (err) return res.status(500).json({ status: 0, message: err });

        try {
            const testimonial = await TestimonialModel.create({
                ...req.body,
                image:         req.files?.image?.[0]?.filename || req.body.image,
                status:        1,
                created_by_id: actor.user.id,
                updated_by_id: actor.user.id,
            });

            return res.status(201).json({ status: 1, message: "Testimonial created successfully", data: testimonial });
        } catch (error) {
            console.error("createTestimonial:", error);
            return res.status(500).json({ status: 0, message: "Server error", error: error.message });
        }
    });
};

const updateTestimonial = async (req, res) => {
    const actor = await requireActor(req, res);
    if (!actor) return;

    multer({ storage }).fields([{ name: "image", maxCount: 1 }])(req, res, async (err) => {
        if (err) return res.status(500).json({ status: 0, message: err });

        try {
            const testimonial = await TestimonialModel.findByPk(req.body.id);
            if (!testimonial) return res.status(400).json({ status: 0, message: "Testimonial not found" });

            delete req.body.created_by_id;

            const updated = await testimonial.update({
                ...req.body,
                image:         req.files?.image?.[0]?.filename || testimonial.image,
                updated_by_id: actor.user.id,
            });

            return res.status(200).json({ status: 1, message: "Testimonial updated successfully", data: updated });
        } catch (error) {
            console.error("updateTestimonial:", error);
            return res.status(500).json({ status: 0, message: "Server error", error: error.message });
        }
    });
};

const deleteTestimonial = async (req, res) => {
    const actor = await requireActor(req, res);
    if (!actor) return;

    try {
        const testimonial = await TestimonialModel.findByPk(req.params.id);
        if (!testimonial) return res.status(400).json({ status: 0, message: "Testimonial not found" });

        await testimonial.destroy();
        return res.status(200).json({ status: 1, message: "Testimonial deleted successfully" });
    } catch (err) {
        console.error("deleteTestimonial:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};




// ─── Blogs ────────────────────────────────────────────────────────────────────

const getBlogs = async (req, res) => {
    const actor = await requireActor(req, res);
    if (!actor) return;

    try {
        const limit       = parseInt(req.body.limit, 10)       || 10;
        const currentPage = parseInt(req.body.currentPage, 10) || 1;
        const offset      = (currentPage - 1) * limit;

        const where = {};

        if (req.body.status !== null && req.body.status !== undefined && req.body.status !== "null") {
            where.status = Number(req.body.status);
        }

        if (req.body.name) {
            where.title = { [Op.like]: `%${req.body.name}%` };
        }

        const { count, rows } = await BlogModel.findAndCountAll({
            where,
            limit,
            offset,
            order:   [["createdAt", "DESC"]],
            include: auditIncludes,
        });

        const data = rows.map((item, index) => ({
            ...item.toJSON(),
            sno: offset + index + 1,
        }));

        return res.status(200).json({ status: 1, message: "Blogs fetched successfully", count, data });
    } catch (err) {
        console.error("getBlogs:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

const createBlogs = async (req, res) => {
    const actor = await requireActor(req, res);
    if (!actor) return;

    multer({ storage : blogStorage, fileFilter: IMAGE_FILTER })
        .fields([{ name: "image", maxCount: 1 }])(req, res, async (err) => {
        if (err) return res.status(500).json({ status: 0, message: err.message || err });

        try {
            const { title, desc_html, route } = req.body;

            if (!title || !desc_html) {
                return res.status(400).json({ status: 0, message: "title and desc_html are required" });
            }

            delete req.body.createdAt;
            delete req.body.updatedAt;

            const blog = await BlogModel.create({
                ...req.body,
                image:            req.files?.image?.[0]?.filename || null,
                status:           req.body.status ?? 1,
                route:            route?.trim() || generateRoute(title),
                created_by_id:    actor.user.id,
                updated_by_id:    actor.user.id,
            });

            return res.status(201).json({ status: 1, message: "Blog created successfully", data: blog });
        } catch (error) {
            console.error("createBlogs:", error);
            return res.status(500).json({ status: 0, message: "Server error", error: error.message });
        }
    });
};

const updateBlogs = async (req, res) => {
    const actor = await requireActor(req, res);
    if (!actor) return;

    multer({ storage : blogStorage }).fields([{ name: "image", maxCount: 1 }])(req, res, async (err) => {
        if (err) return res.status(500).json({ status: 0, message: err.message || err });

        try {
            const blog = await BlogModel.findByPk(req.body.id);
            if (!blog) return res.status(400).json({ status: 0, message: "Blog not found" });

            // Never overwrite audit create fields
            delete req.body.created_by_id;
            delete req.body.createdAt;
            delete req.body.updatedAt;

            const updated = await blog.update({
                ...req.body,
                image:         req.files?.image?.[0]?.filename || blog.image,
                route:         req.body.route?.trim() || (req.body.title ? generateRoute(req.body.title) : blog.route),
                updated_by_id: actor.user.id,
            });

            return res.status(200).json({ status: 1, message: "Blog updated successfully", data: updated });
        } catch (error) {
            console.error("updateBlogs:", error);
            return res.status(500).json({ status: 0, message: "Server error", error: error.message });
        }
    });
};

const deleteBlogs = async (req, res) => {
    const actor = await requireActor(req, res);
    if (!actor) return;

    try {
        const blog = await BlogModel.findByPk(req.params.id);
        if (!blog) return res.status(400).json({ status: 0, message: "Blog not found" });

        await blog.destroy();
        return res.status(200).json({ status: 1, message: "Blog deleted successfully" });
    } catch (err) {
        console.error("deleteBlogs:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};




// ─── Categories ───────────────────────────────────────────────────────────────

// ── Helpers ──────────────────────────────────────────────────────────────────


const generateSlug = (name) =>
    name.trim().toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");

// ── GET (all 3 levels nested) ─────────────────────────────────────────────────

const getCategories = async (req, res) => {
    const actor = await requireActor(req, res);
    if (!actor) return;

    try {
        const where = {};

        // ✅ filter by level if provided — otherwise default to level 1
        where.level = req.body.level !== undefined ? Number(req.body.level) : 1;

        if (req.body.status !== null && req.body.status !== undefined && req.body.status !== "null") {
            where.status = Number(req.body.status);
        }

        if (req.body.name?.trim()) {
            where.name = { [Op.like]: `%${req.body.name.trim()}%` };
        }

        const limit       = parseInt(req.body.limit, 10)       || 10;
        const currentPage = parseInt(req.body.currentPage, 10) || 1;
        const offset      = (currentPage - 1) * limit;

        const { count, rows } = await CategoryModel.findAndCountAll({
            where,
            limit,
            offset,
            order:   [["createdAt", "DESC"]],
            include: [
                // only include subCategories when fetching level 1
                ...(where.level === 1 ? [{
                    model:    CategoryModel,
                    as:       "subCategories",
                    required: false,
                    include: [{
                        model:    CategoryModel,
                        as:       "subCategories",
                        required: false,
                    }],
                }] : []),
                // include parent when fetching level 2 or 3
                ...(where.level > 1 ? [{
                    model:      CategoryModel,
                    as:         "parentCategory",
                    attributes: ["id", "name", "slug"],
                    required:   false,
                }] : []),
                ...auditIncludes,
            ],
        });

        const data = rows.map((item, index) => ({
            ...item.toJSON(),
            sno: offset + index + 1,
        }));

        return res.status(200).json({ status: 1, message: "Categories fetched successfully", count, data });
    } catch (err) {
        console.error("getCategories:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};
// ── GET FLAT (all categories without nesting — useful for dropdowns) ──────────

const getCategoriesFlat = async (req, res) => {
    const actor = await requireActor(req, res);
    if (!actor) return;

    try {
        const where = { status: 1 };
        if (req.body.level)     where.level     = Number(req.body.level);
        if (req.body.parent_id) where.parent_id = Number(req.body.parent_id);

        const data = await CategoryModel.findAll({
            where,
            order:      [["name", "ASC"]],
            attributes: ["id", "name", "slug", "level", "parent_id", "thumbnail", "status"],
        });

        return res.status(200).json({ status: 1, message: "Categories fetched successfully", data });
    } catch (err) {
        console.error("getCategoriesFlat:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// ── CREATE ────────────────────────────────────────────────────────────────────

const createCategory = async (req, res) => {
    const actor = await requireActor(req, res);
    if (!actor) return;

    multer({ storage, fileFilter: IMAGE_FILTER })
        .fields([
            { name: "thumbnail", maxCount: 1 },
            { name: "banner",    maxCount: 1 },
        ])(req, res, async (err) => {
        if (err) return res.status(500).json({ status: 0, message: err.message || err });

        try {
            const { name, level = 1, parent_id = null, description, showinheader = 0, status = 1 } = req.body;

            if (!name) {
                return res.status(400).json({ status: 0, message: "name is required" });
            }

            // ── Level validation ──────────────────────────────────
            const lvl = Number(level);

            if (lvl === 2 || lvl === 3) {
                if (!parent_id) {
                    return res.status(400).json({ status: 0, message: `parent_id is required for level ${lvl}` });
                }

                const parent = await CategoryModel.findByPk(parent_id);
                if (!parent) {
                    return res.status(400).json({ status: 0, message: "Parent category not found" });
                }

                // level 2 parent must be level 1, level 3 parent must be level 2
                if (Number(parent.level) !== lvl - 1) {
                    return res.status(400).json({
                        status:  0,
                        message: `Level ${lvl} category must have a level ${lvl - 1} parent`,
                    });
                }
            }

            // ── Slug ──────────────────────────────────────────────
            let slug = req.body.slug?.trim() || generateSlug(name);

            // ensure slug is unique
            const slugExists = await CategoryModel.findOne({ where: { slug } });
            if (slugExists) slug = `${slug}-${Date.now()}`;

            delete req.body.createdAt;
            delete req.body.updatedAt;

            const category = await CategoryModel.create({
                name,
                slug,
                description:   description   || null,
                level:         lvl,
                parent_id:     parent_id     || null,
                showinheader:  Number(showinheader),
                status:        Number(status),
                thumbnail:     req.files?.thumbnail?.[0]?.filename || null,
                banner:        req.files?.banner?.[0]?.filename    || null,
                created_by_id: actor.user.id,
                updated_by_id: actor.user.id,
            });

            return res.status(201).json({ status: 1, message: "Category created successfully", data: category });
        } catch (error) {
            console.error("createCategory:", error);
            return res.status(500).json({ status: 0, message: "Server error", error: error.message });
        }
    });
};

// ── UPDATE ────────────────────────────────────────────────────────────────────

const updateCategory = async (req, res) => {
    const actor = await requireActor(req, res);
    if (!actor) return;

    multer({ storage, fileFilter: IMAGE_FILTER })
        .fields([
            { name: "thumbnail", maxCount: 1 },
            { name: "banner",    maxCount: 1 },
        ])(req, res, async (err) => {
        if (err) return res.status(500).json({ status: 0, message: err.message || err });

        try {
            const { id } = req.body;
            if (!id) return res.status(400).json({ status: 0, message: "id is required" });

            const category = await CategoryModel.findByPk(id);
            if (!category) return res.status(400).json({ status: 0, message: "Category not found" });

            // ── Slug update (only if name changed and no custom slug) ─
            let slug = category.slug;
            if (req.body.slug?.trim()) {
                slug = req.body.slug.trim();
            } else if (req.body.name && req.body.name !== category.name) {
                slug = generateSlug(req.body.name);
                const slugExists = await CategoryModel.findOne({ where: { slug } });
                if (slugExists && slugExists.id !== category.id) slug = `${slug}-${Date.now()}`;
            }

            // Never overwrite audit create fields
            delete req.body.created_by_id;
            delete req.body.createdAt;
            delete req.body.updatedAt;

            const updated = await category.update({
                name:          req.body.name         ?? category.name,
                slug,
                description:   req.body.description  ?? category.description,
                level:         req.body.level         !== undefined ? Number(req.body.level)        : category.level,
                parent_id:     req.body.parent_id     !== undefined ? req.body.parent_id            : category.parent_id,
                showinheader:  req.body.showinheader  !== undefined ? Number(req.body.showinheader) : category.showinheader,
                status:        req.body.status        !== undefined ? Number(req.body.status)       : category.status,
                thumbnail:     req.files?.thumbnail?.[0]?.filename || category.thumbnail,
                banner:        req.files?.banner?.[0]?.filename    || category.banner,
                updated_by_id: actor.user.id,
            });

            return res.status(200).json({ status: 1, message: "Category updated successfully", data: updated });
        } catch (error) {
            console.error("updateCategory:", error);
            return res.status(500).json({ status: 0, message: "Server error", error: error.message });
        }
    });
};

// ── DELETE ────────────────────────────────────────────────────────────────────

const deleteCategory = async (req, res) => {
    const actor = await requireActor(req, res);
    if (!actor) return;

    try {
        const category = await CategoryModel.findByPk(req.params.id, {
            include: [{ model: CategoryModel, as: "subCategories", required: false }],
        });

        if (!category) return res.status(400).json({ status: 0, message: "Category not found" });

        // Block deletion if it has children
        if (category.subCategories?.length > 0) {
            return res.status(400).json({
                status:  0,
                message: "Cannot delete category with subcategories. Delete subcategories first.",
            });
        }

        await category.destroy();
        return res.status(200).json({ status: 1, message: "Category deleted successfully" });
    } catch (err) {
        console.error("deleteCategory:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};




// ─── Brands ───────────────────────────────────────────────────────────────────


const getBrands = async (req, res) => {
    const actor = await requireActor(req, res);
    if (!actor) return;

    try {
        const limit       = parseInt(req.body.limit, 10)       || 10;
        const currentPage = parseInt(req.body.currentPage, 10) || 1;
        const offset      = (currentPage - 1) * limit;

        const where = {};

        if (req.body.status !== null && req.body.status !== undefined && req.body.status !== "null") {
            where.status = Number(req.body.status);
        }

        if (req.body.name?.trim()) {
            where.name = { [Op.like]: `%${req.body.name.trim()}%` };
        }

        const { count, rows } = await BrandModel.findAndCountAll({
            where,
            limit,
            offset,
            order:   [["createdAt", "DESC"]],
            include: auditIncludes,
        });

        const data = rows.map((item, index) => ({
            ...item.toJSON(),
            sno: offset + index + 1,
        }));

        return res.status(200).json({
            status:  1,
            message: "Brands fetched successfully",
            count,
            data,
            pagination: {
                totalItems: count,
                currentPage,
                limit,
                totalPages: Math.ceil(count / limit),
            },
        });
    } catch (err) {
        console.error("getBrands:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

const createBrands = async (req, res) => {
    const actor = await requireActor(req, res);
    if (!actor) return;

    multer({ storage, fileFilter: IMAGE_FILTER })
        .fields([
            { name: "banner",    maxCount: 1 },
            { name: "thumbnail", maxCount: 1 },
        ])(req, res, async (err) => {
        if (err) return res.status(500).json({ status: 0, message: err.message || err });

        try {
            const { name } = req.body;
            if (!name) return res.status(400).json({ status: 0, message: "name is required" });

            delete req.body.createdAt;
            delete req.body.updatedAt;

            const brand = await BrandModel.create({
                ...req.body,
                banner:        req.files?.banner?.[0]?.filename    || null,
                thumbnail:     req.files?.thumbnail?.[0]?.filename || null,
                status:        1,
                route:         req.body.route?.trim() || generateRoute(name),
                created_by_id: actor.user.id,
                updated_by_id: actor.user.id,
            });

            return res.status(201).json({ status: 1, message: "Brand created successfully", data: brand });
        } catch (error) {
            console.error("createBrands:", error);
            return res.status(500).json({ status: 0, message: "Server error", error: error.message });
        }
    });
};

const updateBrands = async (req, res) => {
    const actor = await requireActor(req, res);
    if (!actor) return;

    multer({ storage, fileFilter: IMAGE_FILTER })
        .fields([
            { name: "banner",    maxCount: 1 },
            { name: "thumbnail", maxCount: 1 },
        ])(req, res, async (err) => {
        if (err) return res.status(500).json({ status: 0, message: err.message || err });

        try {
            const brand = await BrandModel.findByPk(req.body.id);
            if (!brand) return res.status(400).json({ status: 0, message: "Brand not found" });

            // Never overwrite audit create fields
            delete req.body.created_by_id;
            delete req.body.createdAt;
            delete req.body.updatedAt;

            const updated = await brand.update({
                ...req.body,
                banner:        req.files?.banner?.[0]?.filename    || brand.banner,
                thumbnail:     req.files?.thumbnail?.[0]?.filename || brand.thumbnail,
                route:         req.body.route?.trim() || (req.body.name ? generateRoute(req.body.name) : brand.route),
                updated_by_id: actor.user.id,
            });

            return res.status(200).json({ status: 1, message: "Brand updated successfully", data: updated });
        } catch (error) {
            console.error("updateBrands:", error);
            return res.status(500).json({ status: 0, message: "Server error", error: error.message });
        }
    });
};

const deleteBrands = async (req, res) => {
    const actor = await requireActor(req, res);
    if (!actor) return;

    try {
        const brand = await BrandModel.findByPk(req.params.id);
        if (!brand) return res.status(400).json({ status: 0, message: "Brand not found" });

        await brand.destroy();
        return res.status(200).json({ status: 1, message: "Brand deleted successfully" });
    } catch (err) {
        console.error("deleteBrands:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};


// ─── Settings Controller ──────────────────────────────────────────────────────

const SETTINGS_ID = 1; // Always a single row

// ── GET ───────────────────────────────────────────────────────────────────────

const getSettings = async (req, res) => {
    try {
        const settings = await SettingsModel.findByPk(SETTINGS_ID);

        if (!settings) {
            return res.status(400).json({ status: 0, message: "Settings not found" });
        }

        return res.status(200).json({
            status:  1,
            message: "Settings fetched successfully",
            data:    settings,
        });
    } catch (err) {
        console.error("getSettings:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// ── UPDATE (upsert) ───────────────────────────────────────────────────────────

const updateSettings = async (req, res) => {
    try {
        // Sanitize — never let client overwrite timestamps or id
        delete req.body.id;
        delete req.body.createdAt;
        delete req.body.updatedAt;

        // ── flash_messages must be a valid array ──────────────────
        if (req.body.flash_messages !== undefined) {
            let msgs = req.body.flash_messages;

            if (typeof msgs === "string") {
                try { msgs = JSON.parse(msgs); } catch { msgs = []; }
            }

            if (!Array.isArray(msgs)) {
                return res.status(400).json({
                    status:  0,
                    message: "flash_messages must be an array of strings",
                });
            }

            // filter out empty strings
            req.body.flash_messages = msgs.map((m) => String(m).trim()).filter(Boolean);
        }

        const existing = await SettingsModel.findByPk(SETTINGS_ID);

        if (existing) {
            await existing.update(req.body);
            return res.status(200).json({
                status:  1,
                message: "Settings updated successfully",
                data:    existing,
            });
        }

        // First time — create with fixed id
        const created = await SettingsModel.create({ id: SETTINGS_ID, ...req.body });
        return res.status(201).json({
            status:  1,
            message: "Settings created successfully",
            data:    created,
        });
    } catch (err) {
        console.error("updateSettings:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// ── ADD single flash message ───────────────────────────────────────────────────

const addFlashMessage = async (req, res) => {
    try {
        const { message } = req.body;
        if (!message?.trim()) {
            return res.status(400).json({ status: 0, message: "message is required" });
        }

        const settings = await SettingsModel.findByPk(SETTINGS_ID);

        const current = Array.isArray(settings?.flash_messages) ? settings.flash_messages : [];

        if (settings) {
            await settings.update({ flash_messages: [...current, message.trim()] });
        } else {
            await SettingsModel.create({ id: SETTINGS_ID, flash_messages: [message.trim()] });
        }

        return res.status(200).json({
            status:  1,
            message: "Flash message added successfully",
            data:    { flash_messages: [...current, message.trim()] },
        });
    } catch (err) {
        console.error("addFlashMessage:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// ── REMOVE single flash message by index ─────────────────────────────────────

const removeFlashMessage = async (req, res) => {
    try {
        const index = parseInt(req.body.index, 10);

        if (isNaN(index)) {
            return res.status(400).json({ status: 0, message: "index is required" });
        }

        const settings = await SettingsModel.findByPk(SETTINGS_ID);
        if (!settings) return res.status(400).json({ status: 0, message: "Settings not found" });

        const current = Array.isArray(settings.flash_messages) ? [...settings.flash_messages] : [];

        if (index < 0 || index >= current.length) {
            return res.status(400).json({ status: 0, message: "Invalid index" });
        }

        current.splice(index, 1);
        await settings.update({ flash_messages: current });

        return res.status(200).json({
            status:  1,
            message: "Flash message removed successfully",
            data:    { flash_messages: current },
        });
    } catch (err) {
        console.error("removeFlashMessage:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};



// ─── Category Ads ─────────────────────────────────────────────────────────────

// ── GET ───────────────────────────────────────────────────────────────────────

const getCategoryAds = async (req, res) => {
    const actor = await requireActor(req, res);
    if (!actor) return;

    try {
        const where = {};

        if (req.body.status !== null && req.body.status !== undefined && req.body.status !== "null") {
            where.status = Number(req.body.status);
        }

        const limit       = parseInt(req.body.limit, 10)       || 10;
        const currentPage = parseInt(req.body.currentPage, 10) || 1;
        const offset      = (currentPage - 1) * limit;

        const { count, rows } = await CategoryAdsModel.findAndCountAll({
            where,
            limit,
            offset,
            order:   [["createdAt", "DESC"]],
            include: auditIncludes,
        });

        const data = rows.map((item, index) => ({
            ...item.toJSON(),
            sno: offset + index + 1,
        }));

        return res.status(200).json({
            status:  1,
            message: "Category ads fetched successfully",
            count,
            data,
        });
    } catch (err) {
        console.error("getCategoryAds:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};

// ── CREATE ────────────────────────────────────────────────────────────────────

const createCategoryAds = async (req, res) => {
    const actor = await requireActor(req, res);
    if (!actor) return;

    multer({ storage, fileFilter: IMAGE_FILTER })
        .fields([{ name: "banner", maxCount: 1 }])(req, res, async (err) => {
        if (err) return res.status(500).json({ status: 0, message: err.message || err });

        try {
            const { title, description, buttonname, ctaLink } = req.body;

            if (!title) {
                return res.status(400).json({ status: 0, message: "title is required" });
            }

            delete req.body.createdAt;
            delete req.body.updatedAt;

            const ad = await CategoryAdsModel.create({
                title,
                description:   description  || null,
                buttonname:    buttonname   || null,
                ctaLink:       ctaLink      || null,
                banner:        req.files?.banner?.[0]?.filename || null,
                status:        1,
                created_by_id: actor.user.id,
                updated_by_id: actor.user.id,
            });

            return res.status(201).json({ status: 1, message: "Category ad created successfully", data: ad });
        } catch (error) {
            console.error("createCategoryAds:", error);
            return res.status(500).json({ status: 0, message: "Server error", error: error.message });
        }
    });
};

// ── UPDATE ────────────────────────────────────────────────────────────────────

const updateCategoryAds = async (req, res) => {
    const actor = await requireActor(req, res);
    if (!actor) return;

    multer({ storage, fileFilter: IMAGE_FILTER })
        .fields([{ name: "banner", maxCount: 1 }])(req, res, async (err) => {
        if (err) return res.status(500).json({ status: 0, message: err.message || err });

        try {
            const { id } = req.body;
            if (!id) return res.status(400).json({ status: 0, message: "id is required" });

            const ad = await CategoryAdsModel.findByPk(id);
            if (!ad) return res.status(404).json({ status: 0, message: "Category ad not found" });

            // Never overwrite audit create fields
            delete req.body.created_by_id;
            delete req.body.createdAt;
            delete req.body.updatedAt;

            const updated = await ad.update({
                title:         req.body.title       ?? ad.title,
                description:   req.body.description ?? ad.description,
                buttonname:    req.body.buttonname  ?? ad.buttonname,
                ctaLink:       req.body.ctaLink     ?? ad.ctaLink,
                status:        req.body.status !== undefined ? Number(req.body.status) : ad.status,
                banner:        req.files?.banner?.[0]?.filename || ad.banner,
                updated_by_id: actor.user.id,
            });

            return res.status(200).json({ status: 1, message: "Category ad updated successfully", data: updated });
        } catch (error) {
            console.error("updateCategoryAds:", error);
            return res.status(500).json({ status: 0, message: "Server error", error: error.message });
        }
    });
};

// ── DELETE ────────────────────────────────────────────────────────────────────

const deleteCategoryAds = async (req, res) => {
    const actor = await requireActor(req, res);
    if (!actor) return;

    try {
        const ad = await CategoryAdsModel.findByPk(req.params.id);
        if (!ad) return res.status(404).json({ status: 0, message: "Category ad not found" });

        await ad.destroy();
        return res.status(200).json({ status: 1, message: "Category ad deleted successfully" });
    } catch (err) {
        console.error("deleteCategoryAds:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};





// ── GET ALL ────────────────────────────────────────────────────────────────
 
const getHeroCarouselAds = async (req, res) => {
    const actor = await requireActor(req, res);
    if (!actor) return;
 
    try {
        const where = {};
 
        if (req.body.status !== null && req.body.status !== undefined && req.body.status !== "null") {
            where.status = Number(req.body.status);
        }
 
        const limit = parseInt(req.body.limit, 10) || 10;
        const currentPage = parseInt(req.body.currentPage, 10) || 1;
        const offset = (currentPage - 1) * limit;
 
        const { count, rows } = await heroCarouselAds.findAndCountAll({
            where,
            limit,
            offset,
            order: [["createdAt", "DESC"]],
            include: auditIncludes,
        });
 
        const data = rows.map((item, index) => ({
            ...item.toJSON(),
            sno: offset + index + 1,
        }));
 
        return res.status(200).json({
            status: 1,
            message: "Hero carousel ads fetched successfully",
            count,
            data,
        });
    } catch (err) {
        console.error("getHeroCarouselAds:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};
 
// ── GET BY ID ──────────────────────────────────────────────────────────────
 
const getHeroCarouselAdsById = async (req, res) => {
    const actor = await requireActor(req, res);
    if (!actor) return;
 
    try {
        const { id } = req.params;
 
        if (!id) {
            return res.status(400).json({ status: 0, message: "ID is required" });
        }
 
        const ad = await heroCarouselAds.findByPk(id, {
            include: auditIncludes,
        });
 
        if (!ad) {
            return res.status(404).json({ status: 0, message: "Hero carousel ads not found" });
        }
 
        return res.status(200).json({
            status: 1,
            message: "Hero carousel ads fetched successfully",
            data: ad,
        });
    } catch (err) {
        console.error("getHeroCarouselAdsById:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};
 
// ── CREATE ─────────────────────────────────────────────────────────────────
 
const createHeroCarouselAds = async (req, res) => {
    const actor = await requireActor(req, res);
    if (!actor) return;
 
      multer({ storage, fileFilter: IMAGE_FILTER })
        .fields([
            { name: "section1_image", maxCount: 1 },
            { name: "section2_image", maxCount: 1 },
            { name: "section3_image", maxCount: 1 },
            { name: "section4_image", maxCount: 1 },
            { name: "section5_image", maxCount: 1 },
        ])(req, res, async (err) => {
            if (err) return res.status(500).json({ status: 0, message: err.message || err });
 
            try {
                const {
                    section1_title,
                    section1_desc,
                    section1_buttonText,
                    section1_buttonLink,
                    section2_title,
                    section2_desc,
                    section2_price,
                    section2_strikePrice,
                    section2_buttonText,
                    section2_buttonLink,
                    section3_title,
                    section3_desc,
                    section4_title,
                    section4_desc,
                    section4_buttonText,
                    section4_buttonLink,
                    section5_title,
                    section5_desc,
                    section5_price,
                    section5_strikePrice,
                    section5_buttonText,
                    section5_buttonLink,
                } = req.body;
 
                delete req.body.createdAt;
                delete req.body.updatedAt;
 
                const ad = await heroCarouselAds.create({
                    section1_title: section1_title || null,
                    section1_desc: section1_desc || null,
                    section1_image: req.files?.section1_image?.[0]?.filename || null,
                    section1_buttonText: section1_buttonText || null,
                    section1_buttonLink: section1_buttonLink || null,
 
                    section2_title: section2_title || null,
                    section2_desc: section2_desc || null,
                    section2_price: section2_price || null,
                    section2_strikePrice: section2_strikePrice || null,
                    section2_image: req.files?.section2_image?.[0]?.filename || null,
                    section2_buttonText: section2_buttonText || null,
                    section2_buttonLink: section2_buttonLink || null,
 
                    section3_title: section3_title || null,
                    section3_desc: section3_desc || null,
                    section3_image: req.files?.section3_image?.[0]?.filename || null,
 
                    section4_title: section4_title || null,
                    section4_desc: section4_desc || null,
                    section4_image: req.files?.section4_image?.[0]?.filename || null,
                    section4_buttonText: section4_buttonText || null,
                    section4_buttonLink: section4_buttonLink || null,
 
                    section5_title: section5_title || null,
                    section5_desc: section5_desc || null,
                    section5_price: section5_price || null,
                    section5_strikePrice: section5_strikePrice || null,
                    section5_image: req.files?.section5_image?.[0]?.filename || null,
                    section5_buttonText: section5_buttonText || null,
                    section5_buttonLink: section5_buttonLink || null,
 
                    status: 1,
                    created_by_id: actor.user.id,
                    updated_by_id: actor.user.id,
                });
 
                return res.status(201).json({
                    status: 1,
                    message: "Hero carousel ads created successfully",
                    data: ad,
                });
            } catch (error) {
                console.error("createHeroCarouselAds:", error);
                return res.status(500).json({ status: 0, message: "Server error", error: error.message });
            }
        });
 };
 
// ── UPDATE ─────────────────────────────────────────────────────────────────
 
const updateHeroCarouselAds = async (req, res) => {
    const actor = await requireActor(req, res);
    if (!actor) return;
 
    multer({ storage, fileFilter: IMAGE_FILTER })
        .fields([
            { name: "section1_image", maxCount: 1 },
            { name: "section2_image", maxCount: 1 },
            { name: "section3_image", maxCount: 1 },
            { name: "section4_image", maxCount: 1 },
            { name: "section5_image", maxCount: 1 },
        ])(req, res, async (err) => {
            if (err) return res.status(500).json({ status: 0, message: err.message || err });
 
            try {
                const { id } = req.body || req.params;
                if (!id) return res.status(400).json({ status: 0, message: "ID is required" });
 
                const ad = await heroCarouselAds.findByPk(id);
                if (!ad) return res.status(404).json({ status: 0, message: "Hero carousel ads not found" });
 
                // Never overwrite audit create fields
                delete req.body.created_by_id;
                delete req.body.createdAt;
                delete req.body.updatedAt;
 
                const updated = await ad.update({
                    section1_title: req.body.section1_title ?? ad.section1_title,
                    section1_desc: req.body.section1_desc ?? ad.section1_desc,
                    section1_image: req.files?.section1_image?.[0]?.filename || ad.section1_image,
                    section1_buttonText: req.body.section1_buttonText ?? ad.section1_buttonText,
                    section1_buttonLink: req.body.section1_buttonLink ?? ad.section1_buttonLink,
 
                    section2_title: req.body.section2_title ?? ad.section2_title,
                    section2_desc: req.body.section2_desc ?? ad.section2_desc,
                    section2_price: req.body.section2_price ?? ad.section2_price,
                    section2_strikePrice: req.body.section2_strikePrice ?? ad.section2_strikePrice,
                    section2_image: req.files?.section2_image?.[0]?.filename || ad.section2_image,
                    section2_buttonText: req.body.section2_buttonText ?? ad.section2_buttonText,
                    section2_buttonLink: req.body.section2_buttonLink ?? ad.section2_buttonLink,
 
                    section3_title: req.body.section3_title ?? ad.section3_title,
                    section3_desc: req.body.section3_desc ?? ad.section3_desc,
                    section3_image: req.files?.section3_image?.[0]?.filename || ad.section3_image,
 
                    section4_title: req.body.section4_title ?? ad.section4_title,
                    section4_desc: req.body.section4_desc ?? ad.section4_desc,
                    section4_image: req.files?.section4_image?.[0]?.filename || ad.section4_image,
                    section4_buttonText: req.body.section4_buttonText ?? ad.section4_buttonText,
                    section4_buttonLink: req.body.section4_buttonLink ?? ad.section4_buttonLink,
 
                    section5_title: req.body.section5_title ?? ad.section5_title,
                    section5_desc: req.body.section5_desc ?? ad.section5_desc,
                    section5_price: req.body.section5_price ?? ad.section5_price,
                    section5_strikePrice: req.body.section5_strikePrice ?? ad.section5_strikePrice,
                    section5_image: req.files?.section5_image?.[0]?.filename || ad.section5_image,
                    section5_buttonText: req.body.section5_buttonText ?? ad.section5_buttonText,
                    section5_buttonLink: req.body.section5_buttonLink ?? ad.section5_buttonLink,
 
                    status: req.body.status !== undefined ? Number(req.body.status) : ad.status,
                    updated_by_id: actor.user.id,
                });
 
                return res.status(200).json({
                    status: 1,
                    message: "Hero carousel ads updated successfully",
                    data: updated,
                });
            } catch (error) {
                console.error("updateHeroCarouselAds:", error);
                return res.status(500).json({ status: 0, message: "Server error", error: error.message });
            }
        });
};
 
// ── DELETE ─────────────────────────────────────────────────────────────────
 
const deleteHeroCarouselAds = async (req, res) => {
    const actor = await requireActor(req, res);
    if (!actor) return;
 
    try {
        const { id } = req.params;
 
        const ad = await heroCarouselAds.findByPk(id);
        if (!ad) return res.status(404).json({ status: 0, message: "Hero carousel ads not found" });
 
        await ad.destroy();
        return res.status(200).json({ status: 1, message: "Hero carousel ads deleted successfully" });
    } catch (err) {
        console.error("deleteHeroCarouselAds:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};



// ══════════════════════════════════════════════════════════════════════════════
// PRODUCTS
// ══════════════════════════════════════════════════════════════════════════════
 


const parseJSON = (value, fallback = []) => {
    if (value === undefined || value === null) return fallback;
    if (typeof value === "object") return value; // already parsed (e.g. sent as JSON body)
    try {
        return JSON.parse(value);
    } catch {
        return fallback;
    }
};


const validatePricing = (pricing_type, strengths, quantity_options, amount) => {
    if (pricing_type === "strength_qty") {
        if (!Array.isArray(strengths) || strengths.length === 0)
            return "At least one strength is required for strength_qty pricing";
        for (const s of strengths) {
            if (!s.value || Number(s.value) <= 0) return "Strength value must be > 0";
            if (!Array.isArray(s.quantities) || s.quantities.length === 0)
                return `Strength ${s.value}${s.unit || ""} must have at least one quantity option`;
            for (const q of s.quantities) {
                if (!q.value || Number(q.value) <= 0) return "Quantity value must be > 0";
                if (!q.price || Number(q.price) <= 0) return "Price is required for each quantity option";
            }
        }
    }
    if (pricing_type === "qty_only") {
        if (!Array.isArray(quantity_options) || quantity_options.length === 0)
            return "At least one quantity option is required for qty_only pricing";
        for (const q of quantity_options) {
            if (!q.value || Number(q.value) <= 0) return "Quantity value must be > 0";
            if (!q.price || Number(q.price) <= 0) return "Price is required for each quantity option";
        }
    }
    if (pricing_type === "flat") {
        if (!amount || Number(amount) <= 0)
            return "A flat price (amount) is required for flat pricing";
    }
    return null;
};


// ── GET (paginated) ───────────────────────────────────────────────────────────
 
const getProducts = async (req, res) => {
    const actor = await requireActor(req, res); if (!actor) return;
    try {
        const where = {};
        if (req.body.name?.trim()) {
            where[Op.or] = [
                { name: { [Op.like]: `%${req.body.name.trim()}%` } },
                { code: { [Op.like]: `%${req.body.name.trim()}%` } },
            ];
        }
        if (req.body.status !== null && req.body.status !== undefined && req.body.status !== "null") where.status = Number(req.body.status);
        if (req.body.pricing_type)    where.pricing_type    = req.body.pricing_type;
        if (req.body.product_type_id) where.product_type_id = Number(req.body.product_type_id);
        if (req.body.category_id)     where.category_id     = Number(req.body.category_id);
        if (req.body.brand_id)        where.brand_id        = Number(req.body.brand_id);
        if (req.body.newarrival  !== undefined) where.newarrival  = Number(req.body.newarrival);
        if (req.body.bestselling !== undefined) where.bestselling = Number(req.body.bestselling);
        if (req.body.toppicks    !== undefined) where.toppicks    = Number(req.body.toppicks);
 
        const limit = parseInt(req.body.limit, 10) || 10, currentPage = parseInt(req.body.currentPage, 10) || 1, offset = (currentPage - 1) * limit;
 
        const { count, rows } = await ProductModel.findAndCountAll({
            where, limit, offset, order: [["createdAt", "DESC"]],
            include: [
                { model: CategoryModel,    as: "category",     attributes: ["id", "name", "slug", "level"],              required: false },
                { model: BrandModel,       as: "brand",        attributes: ["id", "name", "route", "thumbnail"],          required: false },
                { model: ProductTypeModel, as: "productType",  attributes: ["id", "name", "dosage_unit", "has_quantity"], required: false },
                { model: ProductImageModel, as: "productimages", required: false },
                ...auditIncludes,
            ],
        });
 
        const data = rows.map((item, index) => ({ ...item.toJSON(), sno: offset + index + 1 }));
        return res.status(200).json({ status: 1, message: "Products fetched successfully", count, data });
    } catch (err) { console.error("getProducts:", err); return res.status(500).json({ status: 0, message: "Server error", error: err.message }); }
};
 
// ── CREATE ────────────────────────────────────────────────────────────────────
 
const createProduct = async (req, res) => {
    const actor = await requireActor(req, res); if (!actor) return;
 
    productUpload(req, res, async (err) => {
        if (err) return res.status(500).json({ status: 0, message: err.message || err });
 
        try {
            const {
                name, code, route, origincountry, quantity, stripeqty, stockoutlimit,
                amount, strikeamount, discount, description,
                descriptionLabel1, descriptionLabel2, descriptionLabel3, descriptionLabel4,
                description1, description2, description3, description4,
                newarrival = 0, bestselling = 0, toppicks = 0, expecteddelivery = 0,
                category_id, brand_id, brand_id_ref, topbrand_id,
                generic_name, ingredients, prescription = 0,
                expiry_date, returnable = 0, return_days,
                product_type_id, pricing_type = "flat", allow_custom_quantity = 0, status = 1,
                seo_description, canonical_url,
                og_title, og_description, og_image,
                twitter_title, twitter_description, twitter_image,
            } = req.body;
 
            if (!name)            return res.status(400).json({ status: 0, message: "name is required" });
            if (!product_type_id) return res.status(400).json({ status: 0, message: "product_type_id is required" });
 
            const validPricingTypes = ["strength_qty", "qty_only", "flat"];
            if (!validPricingTypes.includes(pricing_type))
                return res.status(400).json({ status: 0, message: `pricing_type must be one of: ${validPricingTypes.join(", ")}` });
 
            const strengths         = parseJSON(req.body.strengths,        []);
            const quantity_options  = parseJSON(req.body.quantity_options, []);
            const faqs              = parseJSON(req.body.faqs,             []);
            const similarProductIds = parseJSON(req.body.similarProductIds, []);
 
            const pricingError = validatePricing(pricing_type, strengths, quantity_options, amount);
            if (pricingError) return res.status(400).json({ status: 0, message: pricingError });
 
            let finalRoute = route?.trim() || generateRoute(name);
            const routeExists = await ProductModel.findOne({ where: { route: finalRoute } });
            if (routeExists) finalRoute = `${finalRoute}-${Date.now()}`;
 
            const product = await ProductModel.create({
                name, code: code || null, route: finalRoute, origincountry: origincountry || null,
                quantity: quantity || 1, stripeqty: stripeqty || null, stockoutlimit: stockoutlimit || 25,
                amount: amount || null, strikeamount: strikeamount || null, discount: discount || null,
                description: description || null,
                descriptionLabel1: descriptionLabel1 || null, descriptionLabel2: descriptionLabel2 || null,
                descriptionLabel3: descriptionLabel3 || null, descriptionLabel4: descriptionLabel4 || null,
                description1: description1 || null, description2: description2 || null,
                description3: description3 || null, description4: description4 || null,
                newarrival: Number(newarrival), bestselling: Number(bestselling), toppicks: Number(toppicks),
                expecteddelivery: Number(expecteddelivery), status: Number(status),
                category_id: category_id ? Number(category_id) : null,
                brand_id: brand_id_ref ? Number(brand_id_ref) : (brand_id ? Number(brand_id) : null),
                topbrand_id: topbrand_id ? Number(topbrand_id) : null,
                generic_name: generic_name || null, ingredients: ingredients || null,
                prescription: Number(prescription), expiry_date: expiry_date || null,
                returnable: Number(returnable), return_days: return_days ? Number(return_days) : null,
                product_type_id: Number(product_type_id), pricing_type,
                strengths:        pricing_type === "strength_qty" ? strengths       : [],
                quantity_options: pricing_type === "qty_only"     ? quantity_options : [],
                allow_custom_quantity: Number(allow_custom_quantity), faqs,
                seo_description: seo_description || null, canonical_url: canonical_url || null,
                og_title: og_title || null, og_description: og_description || null, og_image: og_image || null,
                twitter_title: twitter_title || null, twitter_description: twitter_description || null, twitter_image: twitter_image || null,
                mainimage: req.files?.mainimage?.[0]?.filename || null,
                created_by_id: actor.user.id, updated_by_id: actor.user.id,
            });
 
            // ── Additional gallery images — use ProductImageModel directly ──
            if (req.files?.images?.length) {
                const imageRecords = req.files.images.map((file, i) => ({
                    product_id: product.id,
                    image:      file.filename,
                    alt:        req.body[`images_alt[${i}]`] || "",
                    sort_order: i,
                }));
                await ProductImageModel.bulkCreate(imageRecords);
            }
 
            // ── Similar products ───────────────────────────────────────────
            if (similarProductIds.length && MODELS.productSimilar) {
                await MODELS.productSimilar.bulkCreate(
                    similarProductIds.map(sid => ({ product_id: product.id, similar_id: Number(sid) })),
                    { ignoreDuplicates: true }
                );
            }
 
            return res.status(201).json({ status: 1, message: "Product created successfully", data: product });
        } catch (error) { console.error("createProduct:", error); return res.status(500).json({ status: 0, message: "Server error", error: error.message }); }
    });
};
 
// ── UPDATE ────────────────────────────────────────────────────────────────────
 
const updateProduct = async (req, res) => {
    const actor = await requireActor(req, res); if (!actor) return;
 
    productUpload(req, res, async (err) => {
        if (err) return res.status(500).json({ status: 0, message: err.message || err });
 
        try {
            const { id } = req.body;
            if (!id) return res.status(400).json({ status: 0, message: "id is required" });
            const product = await ProductModel.findByPk(id);
            if (!product) return res.status(404).json({ status: 0, message: "Product not found" });
 
            const strengths         = parseJSON(req.body.strengths,        product.strengths        || []);
            const quantity_options  = parseJSON(req.body.quantity_options, product.quantity_options || []);
            const faqs              = parseJSON(req.body.faqs,             product.faqs             || []);
            const similarProductIds = parseJSON(req.body.similarProductIds, []);
            const pricing_type      = req.body.pricing_type || product.pricing_type;
 
            if (req.body.pricing_type || req.body.strengths || req.body.quantity_options || req.body.amount) {
                const pricingError = validatePricing(pricing_type, strengths, quantity_options, req.body.amount || product.amount);
                if (pricingError) return res.status(400).json({ status: 0, message: pricingError });
            }
 
            let finalRoute = product.route;
            if (req.body.route?.trim()) { finalRoute = req.body.route.trim(); }
            else if (req.body.name && req.body.name !== product.name) {
                finalRoute = generateRoute(req.body.name);
                const routeExists = await ProductModel.findOne({ where: { route: finalRoute } });
                if (routeExists && Number(routeExists.id) !== Number(id)) finalRoute = `${finalRoute}-${Date.now()}`;
            }
 
            delete req.body.created_by_id; delete req.body.createdAt; delete req.body.updatedAt;
 
            const val = (field, transform = v => v) =>
                req.body[field] !== undefined && req.body[field] !== null && req.body[field] !== ""
                    ? transform(req.body[field]) : product[field];
 
            await product.update({
                name: val("name"), code: val("code"), route: finalRoute,
                origincountry: val("origincountry"), quantity: val("quantity"), stripeqty: val("stripeqty"),
                stockoutlimit: val("stockoutlimit", Number), amount: val("amount"), strikeamount: val("strikeamount"), discount: val("discount"),
                description: val("description"),
                descriptionLabel1: val("descriptionLabel1"), descriptionLabel2: val("descriptionLabel2"),
                descriptionLabel3: val("descriptionLabel3"), descriptionLabel4: val("descriptionLabel4"),
                description1: val("description1"), description2: val("description2"),
                description3: val("description3"), description4: val("description4"),
                newarrival: val("newarrival", Number), bestselling: val("bestselling", Number), toppicks: val("toppicks", Number),
                expecteddelivery: val("expecteddelivery", Number), status: val("status", Number),
                category_id: req.body.category_id  !== undefined ? (req.body.category_id  ? Number(req.body.category_id)  : null) : product.category_id,
                brand_id:    req.body.brand_id_ref !== undefined ? (req.body.brand_id_ref ? Number(req.body.brand_id_ref) : null) : (req.body.brand_id !== undefined ? (req.body.brand_id ? Number(req.body.brand_id) : null) : product.brand_id),
                topbrand_id: req.body.topbrand_id  !== undefined ? (req.body.topbrand_id  ? Number(req.body.topbrand_id)  : null) : product.topbrand_id,
                generic_name: val("generic_name"), ingredients: val("ingredients"),
                prescription: val("prescription", Number), expiry_date: val("expiry_date"),
                returnable: val("returnable", Number),
                return_days: req.body.return_days !== undefined ? (req.body.return_days ? Number(req.body.return_days) : null) : product.return_days,
                product_type_id: val("product_type_id", Number), pricing_type,
                strengths:        pricing_type === "strength_qty" ? strengths        : [],
                quantity_options: pricing_type === "qty_only"     ? quantity_options : [],
                allow_custom_quantity: val("allow_custom_quantity", Number), faqs,
                seo_description: val("seo_description"), canonical_url: val("canonical_url"),
                og_title: val("og_title"), og_description: val("og_description"), og_image: val("og_image"),
                twitter_title: val("twitter_title"), twitter_description: val("twitter_description"), twitter_image: val("twitter_image"),
                mainimage: req.files?.mainimage?.[0]?.filename || product.mainimage,
                updated_by_id: actor.user.id,
            });
 
            // ── Append new gallery images — use ProductImageModel directly ──
            if (req.files?.images?.length) {
                await ProductImageModel.bulkCreate(
                    req.files.images.map((file, i) => ({
                        product_id: product.id, image: file.filename,
                        alt: req.body[`images_alt[${i}]`] || "", sort_order: i,
                    }))
                );
            }
 
            // ── Re-sync similar products ────────────────────────────────────
            if (req.body.similarProductIds !== undefined && MODELS.productSimilar) {
                await MODELS.productSimilar.destroy({ where: { product_id: product.id } });
                if (similarProductIds.length) {
                    await MODELS.productSimilar.bulkCreate(
                        similarProductIds.map(sid => ({ product_id: product.id, similar_id: Number(sid) })),
                        { ignoreDuplicates: true }
                    );
                }
            }
 
            const updated = await ProductModel.findByPk(product.id, {
                include: [
                    { model: CategoryModel,    as: "category",     attributes: ["id", "name", "slug"],              required: false },
                    { model: BrandModel,       as: "brand",        attributes: ["id", "name"],                      required: false },
                    { model: ProductTypeModel, as: "productType",  attributes: ["id", "name", "dosage_unit"],       required: false },
                    { model: ProductImageModel, as: "productimages", required: false },
                    ...auditIncludes,
                ],
            });
 
            return res.status(200).json({ status: 1, message: "Product updated successfully", data: updated });
        } catch (error) { console.error("updateProduct:", error); return res.status(500).json({ status: 0, message: "Server error", error: error.message }); }
    });
};
 
// ── DELETE ────────────────────────────────────────────────────────────────────
 
const deleteProduct = async (req, res) => {
    const actor = await requireActor(req, res); if (!actor) return;
    try {
        const { id } = req.params;
        if (!id) return res.status(400).json({ status: 0, message: "id is required" });
        const product = await ProductModel.findByPk(id);
        if (!product) return res.status(404).json({ status: 0, message: "Product not found" });
 
        // Delete gallery images (files + rows) using ProductImageModel
        const images = await ProductImageModel.findAll({ where: { product_id: id } });
        images.forEach(img => {
            const filePath = path.join("public/product", img.image);
            if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
        });
        await ProductImageModel.destroy({ where: { product_id: id } });
 
        // Delete main image file
        if (product.mainimage) {
            const mainPath = path.join("public/product", product.mainimage);
            if (fs.existsSync(mainPath)) fs.unlinkSync(mainPath);
        }
 
        // Delete similar product links
        if (MODELS.productSimilar) {
            await MODELS.productSimilar.destroy({ where: { product_id: id } });
        }
 
        await product.destroy();
        return res.status(200).json({ status: 1, message: "Product deleted successfully" });
    } catch (err) { console.error("deleteProduct:", err); return res.status(500).json({ status: 0, message: "Server error", error: err.message }); }
};
 
// ── DELETE GALLERY IMAGE ──────────────────────────────────────────────────────
 
const deleteProductImage = async (req, res) => {
    const actor = await requireActor(req, res); if (!actor) return;
    try {
        const { id } = req.params;
        if (!id) return res.status(400).json({ status: 0, message: "id is required" });
 
        // Use ProductImageModel directly — no db reference needed
        const image = await ProductImageModel.findByPk(id);
        if (!image) return res.status(404).json({ status: 0, message: "Image not found" });
 
        const filePath = path.join("public/product", image.image);
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
 
        await image.destroy();
        return res.status(200).json({ status: 1, message: "Image deleted successfully" });
    } catch (err) { console.error("deleteProductImage:", err); return res.status(500).json({ status: 0, message: "Server error", error: err.message }); }
};
 
// ══════════════════════════════════════════════════════════════════════════════
// PRODUCT TYPES  (Product Type + Dosage Form combined — fully dynamic)
// ══════════════════════════════════════════════════════════════════════════════
 
const getProductTypes = async (req, res) => {
    try {
        const where = {};
        if (req.body.status !== undefined && req.body.status !== null && req.body.status !== "null") {
            where.status = Number(req.body.status);
        }
        const types = await ProductTypeModel.findAll({ where, order: [["createdAt", "ASC"]] });
        return res.status(200).json({ status: 1, data: types });
    } catch (err) { return res.status(500).json({ status: 0, message: err.message }); }
};
 
const createProductType = async (req, res) => {
    const actor = await requireActor(req, res); if (!actor) return;
    try {
        const { name, dosage_unit, has_quantity, status } = req.body;
        if (!name) return res.status(400).json({ status: 0, message: "name is required" });
 
        const type = await ProductTypeModel.create({
            name,
            dosage_unit:  dosage_unit  || "mg",   // ← persisted so strength builder knows the unit
            has_quantity: has_quantity ? 1 : 0,
            status:       status !== undefined ? Number(status) : 1,
            created_by_id: actor.user.id,
            updated_by_id: actor.user.id,
        });
 
        return res.status(201).json({ status: 1, message: "Type created successfully", data: type });
    } catch (err) { return res.status(500).json({ status: 0, message: err.message }); }
};
 
const updateProductType = async (req, res) => {
    const actor = await requireActor(req, res); if (!actor) return;
    try {
        const { id, name, dosage_unit, has_quantity, status } = req.body;
        if (!id) return res.status(400).json({ status: 0, message: "id is required" });
 
        const type = await ProductTypeModel.findByPk(id);
        if (!type) return res.status(404).json({ status: 0, message: "Type not found" });
 
        await type.update({
            name:         name         !== undefined ? name                              : type.name,
            dosage_unit:  dosage_unit  !== undefined ? dosage_unit                       : type.dosage_unit,
            has_quantity: has_quantity !== undefined ? (has_quantity ? 1 : 0)            : type.has_quantity,
            status:       status       !== undefined ? Number(status)                    : type.status,
            updated_by_id: actor.user.id,
        });
 
        return res.status(200).json({ status: 1, message: "Type updated successfully", data: type });
    } catch (err) { return res.status(500).json({ status: 0, message: err.message }); }
};
 
const deleteProductType = async (req, res) => {
    const actor = await requireActor(req, res); if (!actor) return;
    try {
        const type = await ProductTypeModel.findByPk(req.params.id);
        if (!type) return res.status(404).json({ status: 0, message: "Type not found" });
 
        // Guard: block deletion if products are using this type
        const inUse = await ProductModel.count({ where: { product_type_id: req.params.id } });
        if (inUse > 0) {
            return res.status(400).json({ status: 0, message: `Cannot delete — ${inUse} product(s) are using this type` });
        }
 
        await type.destroy();
        return res.status(200).json({ status: 1, message: "Type deleted successfully" });
    } catch (err) { return res.status(500).json({ status: 0, message: err.message }); }
};





// GET /get/category-ancestors
// Body: { id: 24 }  ← the category_id stored on the product

const getCategoryAncestors = async (req, res) => {
    const actor = await requireActor(req, res);
    if (!actor) return;

    try {
        const { id } = req.body;
        if (!id) return res.status(400).json({ status: 0, message: "id is required" });

        // Level 3 (sub-sub)
        const level3 = await CategoryModel.findByPk(Number(id), {
            attributes: ['id', 'name', 'parent_id'],
        });
        if (!level3) return res.status(404).json({ status: 0, message: "Category not found" });

        // Level 2 (sub)
        const level2 = level3.parent_id
            ? await CategoryModel.findByPk(level3.parent_id, { attributes: ['id', 'name', 'parent_id'] })
            : null;

        // Level 1 (top)
        const level1 = level2?.parent_id
            ? await CategoryModel.findByPk(level2.parent_id, { attributes: ['id', 'name'] })
            : null;

        return res.status(200).json({
            status: 1,
            data: {
                level3,          // sub-sub  → category_id
                level2,          // sub      → parent_id (cascade trigger)
                level1,          // top      → brand_id  (cascade trigger)
            }
        });
    } catch (err) {
        console.error("getCategoryAncestors:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};





const getBrandsForProduct = async (req, res) => {
    const actor = await requireActor(req, res);
    if (!actor) return;
 
    try {
        const data = await BrandModel.findAll({
            where: {
                status: 1,
            },
            order:      [["name", "ASC"]],
        });
 
        return res.status(200).json({ status: 1, message: "Brands fetched successfully", data });
    } catch (err) {
        console.error("Brands:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};
 




// ── GET TOP-LEVEL CATEGORIES (level 1) ───────────────────────────────────────
// Used by:  "Top Category" dropdown in the product modal
// Endpoint: POST /get/active-brands   ← your Angular calls this
//           (or rename to /get/top-categories if you prefer clean naming)
 
const getTopCategories = async (req, res) => {
    const actor = await requireActor(req, res);
    if (!actor) return;
 
    try {
        const data = await CategoryModel.findAll({
            where: {
                level:  1,
                status: 1,
            },
            order:      [["name", "ASC"]],
              include: [{
    model: CategoryModel,
    as: 'parent',
    attributes: ['id', 'name', 'parent_id'],
    include: [{
      model: CategoryModel,
      as: 'parent',
      attributes: ['id', 'name'],
    }]
  }]
            // attributes: ["id", "name", "slug", "thumbnail", "status"],
        });
 
        return res.status(200).json({ status: 1, message: "Top categories fetched successfully", data });
    } catch (err) {
        console.error("getTopCategories:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};
 
 
// ── GET SUB-CATEGORIES (level 2) under a given level-1 parent ────────────────
// Used by:  "Sub Category" dropdown (triggered when Top Category changes)
// Endpoint: POST /get/subcategory-products
// Body:     { id: <level-1 category id> }
 
const getSubCategories = async (req, res) => {
    const actor = await requireActor(req, res);
    if (!actor) return;
 
    try {
        const { id } = req.body;
        if (!id) return res.status(400).json({ status: 0, message: "id (top-category id) is required" });
 
        const data = await CategoryModel.findAll({
            where: {
                level:     2,
                parent_id: Number(id),
                status:    1,
            },
            order:      [["name", "ASC"]],
            attributes: ["id", "name", "slug", "parent_id", "thumbnail", "status"],
        });
 
        return res.status(200).json({ status: 1, message: "Sub-categories fetched successfully", data });
    } catch (err) {
        console.error("getSubCategories:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};
 
 
// ── GET SUB-SUB-CATEGORIES (level 3) under a given level-2 parent ────────────
// Used by:  "Sub-Sub Category" dropdown (triggered when Sub Category changes)
// Endpoint: POST /get/sub-subcategory-products
// Body:     { id: <level-2 category id> }
 
const getSubSubCategories = async (req, res) => {
    const actor = await requireActor(req, res);
    if (!actor) return;
 
    try {
        const { id } = req.body;
        if (!id) return res.status(400).json({ status: 0, message: "id (sub-category id) is required" });
 
        const data = await CategoryModel.findAll({
            where: {
                level:     3,
                parent_id: Number(id),
                status:    1,
            },
            order:      [["name", "ASC"]],
            attributes: ["id", "name", "slug", "parent_id", "thumbnail", "status"],
        });
 
        return res.status(200).json({ status: 1, message: "Sub-sub-categories fetched successfully", data });
    } catch (err) {
        console.error("getSubSubCategories:", err);
        return res.status(500).json({ status: 0, message: "Server error", error: err.message });
    }
};
 




// ─── Exports ──────────────────────────────────────────────────────────────────

module.exports = {
    adminLogin,

    listEmployees,
    createEmployee,
    updateEmployee,
    deleteEmployee,

    sendPasswordResetEmail,
    resetPassword,
    passwordChange,

    getBanners,
    createBanner,
    updateBanner,
    deleteBanner,

    getTestimonial,
    createTestimonial,
    updateTestimonial,
    deleteTestimonial,

    getBlogs,
    createBlogs,
    updateBlogs,
    deleteBlogs,

    getCategories,
    getCategoriesFlat,
    createCategory,
    updateCategory,
    deleteCategory,


    getBrands,
    createBrands,
    updateBrands,
    deleteBrands,

    getSettings,
    updateSettings,
    addFlashMessage,
    removeFlashMessage,


    getCategoryAds,
    createCategoryAds,
    updateCategoryAds,
    deleteCategoryAds,

    getHeroCarouselAds,
    getHeroCarouselAdsById,
    createHeroCarouselAds,
    updateHeroCarouselAds,
    deleteHeroCarouselAds,



    getProducts,
    createProduct,
    updateProduct,
    deleteProduct,
    deleteProductImage,



    getCategoryAncestors,
    getBrandsForProduct,
    getTopCategories,
    getSubCategories,
    getSubSubCategories,


    getProductTypes,
    createProductType,
    updateProductType,
    deleteProductType,



};