const jwt    = require("jsonwebtoken");
const dotenv = require("dotenv");
dotenv.config();

const MODELS        = require("./models");
const UserModel     = MODELS.users;
const EmployeeModel = MODELS.employee;

// ─── Helpers ──────────────────────────────────────────────────────────────────

const decodeToken = (authHeader) => {
    if (!authHeader) return null;

    const token = authHeader.startsWith("Bearer ")
        ? authHeader.split(" ")[1]
        : authHeader;

    try {
        return jwt.verify(token, process.env.SECRET_KEY);
    } catch (e) {
        console.error("JWT verify failed:", e.message);
        return null;
    }
};

// ─── Legacy ───────────────────────────────────────────────────────────────────

exports.getUser = (token) => {
    try {
        return jwt.verify(token, process.env.SECRET_KEY);
    } catch (e) {
        console.log(e);
        return {};
    }
};

// ─── Token Resolvers ──────────────────────────────────────────────────────────

const getUserFromToken = async (authHeader) => {
    try {
        const decoded = decodeToken(authHeader);
        if (!decoded?.id) return null;

        return await UserModel.findByPk(decoded.id) || null;
    } catch (error) {
        console.error("getUserFromToken:", error.message);
        return null;
    }
};

const getEmployeeFromToken = async (authHeader) => {
    try {
        const decoded = decodeToken(authHeader);
        if (!decoded?.id) return null;

        return await EmployeeModel.findByPk(decoded.id) || null;
    } catch (error) {
        console.error("getEmployeeFromToken:", error.message);
        return null;
    }
};

// ─── Generic Actor ────────────────────────────────────────────────────────────

const getActorFromToken = async (authHeader) => {
    try {
        const decoded = decodeToken(authHeader);
        if (!decoded?.id) return null;

        if (decoded.loginType === "EMPLOYEE") {
            const emp = await EmployeeModel.findByPk(decoded.id);
            if (!emp) return null;
            return { type: "EMPLOYEE", user: emp };
        }

        if (decoded.loginType === "USER") {
            const user = await UserModel.findByPk(decoded.id);
            if (!user) return null;
            return { type: "USER", user };
        }

        return null;
    } catch (e) {
        console.error("getActorFromToken:", e.message);
        return null;
    }
};

// ─── Admin Check ──────────────────────────────────────────────────────────────

const getMainAdminFromToken = async (authHeader) => {
    try {
        const decoded = decodeToken(authHeader);
        if (!decoded?.id) return null;

        if (decoded.loginType !== "EMPLOYEE") return null;

        const admin = await EmployeeModel.findByPk(decoded.id);
        if (!admin || Number(admin.is_admin) !== 1) return null;

        return admin;
    } catch (e) {
        console.error("getMainAdminFromToken:", e.message);
        return null;
    }
};

// ─── Middleware ───────────────────────────────────────────────────────────────

const authMiddleware = async (req, res, next) => {
    const token = req.headers.authorization;
    if (!token) return res.status(401).send("Unauthorized");

    const user = await getUserFromToken(token);
    if (!user) return res.status(403).send("Invalid token");

    req.user = user;
    next();
};

// ─── Exports ──────────────────────────────────────────────────────────────────

module.exports = {
    getUserFromToken,
    getEmployeeFromToken,
    getActorFromToken,
    getMainAdminFromToken,
    authMiddleware,
};