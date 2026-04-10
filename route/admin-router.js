const express = require('express');
const adminRouter = express.Router();
const adminController = require('../app/controller/admin')




adminRouter.post('/employee/list', adminController.listEmployees); 
adminRouter.post('/employee/create', adminController.createEmployee); 
adminRouter.post('/employee/update', adminController.updateEmployee); 
adminRouter.delete('/employee/delete/:id', adminController.deleteEmployee); 




adminRouter.post('/auth/password/forgot',adminController.sendPasswordResetEmail);
adminRouter.post('/auth/password/reset', adminController.resetPassword);
adminRouter.post('/auth/password/change', adminController.passwordChange);


// Settings 

adminRouter.get("/settings",                    adminController.getSettings);
adminRouter.post("/settings/update",            adminController.updateSettings);
adminRouter.post("/settings/flash/add",         adminController.addFlashMessage);
adminRouter.post("/settings/flash/remove",      adminController.removeFlashMessage);

// home banners //

adminRouter.post('/banners/create', adminController.createBanner); 
adminRouter.post('/banners/update', adminController.updateBanner); 
adminRouter.post('/banners/getBanners', adminController.getBanners); 
adminRouter.delete('/banners/delete/:id', adminController.deleteBanner); 


//Testimonial

adminRouter.post('/getTestimonials', adminController.getTestimonial); 
adminRouter.post('/testimonials/create', adminController.createTestimonial); 
adminRouter.post('/testimonials/update', adminController.updateTestimonial); 
adminRouter.delete('/testimonial/delete/:id', adminController.deleteTestimonial); 


// blog 

adminRouter.post('/blog/getBlogs', adminController.getBlogs); 
adminRouter.post('/blog/create', adminController.createBlogs); 
adminRouter.post('/blog/update', adminController.updateBlogs); 
adminRouter.delete('/blog/delete/:id', adminController.deleteBlogs);  


//category

adminRouter.post("/category/list",       adminController.getCategories);
adminRouter.post("/category/flat",       adminController.getCategoriesFlat);
adminRouter.post("/category/create",     adminController.createCategory);
adminRouter.post("/category/update",     adminController.updateCategory);
adminRouter.delete("/category/delete/:id",      adminController.deleteCategory);


//brands

adminRouter.post("/brands/list",     adminController.getBrands);
adminRouter.post("/brands/create",   adminController.createBrands);
adminRouter.post("/brands/update",   adminController.updateBrands);
adminRouter.delete("/brands/:id",    adminController.deleteBrands);


// category ads


adminRouter.post("/get/category-ads",      adminController.getCategoryAds);
adminRouter.post("/create/category-ads",   adminController.createCategoryAds);
adminRouter.post("/update/category-ads",   adminController.updateCategoryAds);
adminRouter.delete("/category-ads/delete/:id", adminController.deleteCategoryAds);


// Hero carousel ads


adminRouter.post("/get/hero-carousel",      adminController.getHeroCarouselAds);
adminRouter.post("/get/hero-carousel-id",      adminController.getHeroCarouselAdsById);
adminRouter.post("/create/hero-carousel",   adminController.createHeroCarouselAds);
adminRouter.post("/update/hero-carousel",   adminController.updateHeroCarouselAds);
adminRouter.delete("/hero-carousel/delete/:id", adminController.deleteHeroCarouselAds);



//  product

adminRouter.post('/get/products', adminController.getProducts); 
adminRouter.post('/products/create', adminController.createProduct);  
adminRouter.post('/products/update', adminController.updateProduct);  
adminRouter.delete('/products/delete/:id', adminController.deleteProduct);  
adminRouter.delete('/product/image/delete/:id', adminController.deleteProductImage);  


//  categories for product 

adminRouter.post("/get/active-brands",              adminController.getBrandsForProduct);
adminRouter.post("/get/topcategory-products",              adminController.getTopCategories);
adminRouter.post("/get/subcategory-products",        adminController.getSubCategories);
adminRouter.post("/get/sub-subcategory-products",    adminController.getSubSubCategories);
adminRouter.post("/get/category-ancestors", adminController.getCategoryAncestors);

//  product types

adminRouter.post('/product-types/get', adminController.getProductTypes); 
adminRouter.post('/product-types/create', adminController.createProductType); 
adminRouter.post('/product-types/update', adminController.updateProductType); 
adminRouter.delete('/product-types/delete/', adminController.deleteProductType); 




module.exports = adminRouter;



