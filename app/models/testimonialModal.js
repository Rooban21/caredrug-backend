const TestimonialModel = (sequelize, DataTypes) => {
    const Testimonial = sequelize.define('testimonials', {
        id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
        name: { type: DataTypes.STRING, allowNull: true },
        place: { type: DataTypes.STRING, allowNull: true },
        message: { type: DataTypes.STRING(1555), allowNull: true },
        type: { type: DataTypes.STRING, allowNull: true },
        image: { type: DataTypes.STRING, allowNull: true },
        status: { type: DataTypes.STRING, defaultValue: 1 },
        path: {
            type: DataTypes.VIRTUAL,
            get() {
                return `${process.env.URL}public/home/`
            }
        }
    })
    return Testimonial
}

module.exports = TestimonialModel