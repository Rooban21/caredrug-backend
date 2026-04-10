const ProductimageModel = (sequelize, DataTypes) => {
    const Productimage = sequelize.define('productimage', {
        id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
        image: { type: DataTypes.STRING, allowNull: true },
        status: { type: DataTypes.STRING, defaultValue: 1 },
        product_id: { type: DataTypes.INTEGER, allowNull: false },
        path: {
            type: DataTypes.VIRTUAL,
            get() {
                return `${process.env.URL}public/product/`
            }
        }
    })

    Productimage.associate = models => {
        Productimage.belongsTo(models.Product, { foreignKey: 'product_id' });
    };
    
    return Productimage
}

module.exports = ProductimageModel