const express = require('express');
const router = express.Router();
const adminController = require('../app/controller/admin')
const websiteController = require('../app/controller/website')



router.post('/login-admin', adminController.adminLogin); 


// Register
router.post("/register", websiteController.register);
 
// Login
router.post("/login", websiteController.login);
 
// Email verification
router.get("/verify-email", websiteController.verifyEmail);
router.post("/resend-verification",   websiteController.resendVerificationEmail);
 
// Password reset
router.post("/forgot-password", websiteController.forgotPassword);
router.post("/reset-password",  websiteController.resetPassword);

module.exports = router;
