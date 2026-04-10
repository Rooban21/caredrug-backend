const express = require('express');
const router = express.Router();
const websiteController = require('../app/controller/website')





router.get('/public/categories', websiteController.getPublicCategories); 
router.get('/public/get-banners', websiteController.getAllBanners); 
router.get('/public/get-brands', websiteController.getAllBrands); 
router.get('/public/get-category-ads', websiteController.getAllCategoryAds); 
router.post('/get/home-products', websiteController.getHomePageProducts); 
router.get('/get/home-blogs', websiteController.getHomeBlogs); 



module.exports = router;
