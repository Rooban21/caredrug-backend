// models/heroCarouselAdsModel.js
const HeroCarouselAdsModel = (sequelize, DataTypes) => {
    const HeroCarouselAds = sequelize.define("heroCarouselAds", {

        // ── Primary Key ───────────────────────────────────────────
        id: { 
            type: DataTypes.INTEGER, 
            primaryKey: true, 
            autoIncrement: true 
        },

        // ── Section 1 ───────────────────────────────────────────────
        section1_title: { 
            type: DataTypes.STRING, 
            allowNull: true 
        },

        section1_desc: { 
            type: DataTypes.STRING, 
            allowNull: true 
        },

        section1_image: { 
            type: DataTypes.STRING, 
            allowNull: true 
        },

        section1_buttonText: { 
            type: DataTypes.STRING, 
            allowNull: true 
        },

        section1_buttonLink: { 
            type: DataTypes.STRING, 
            allowNull: true 
        },



        // ── Section 2 ───────────────────────────────────────────────
        section2_title: { 
            type: DataTypes.STRING, 
            allowNull: true 
        },

        section2_desc: { 
            type: DataTypes.STRING, 
            allowNull: true 
        },

        section2_price: { 
            type: DataTypes.STRING, 
            allowNull: true 
        },

        section2_strikePrice: { 
            type: DataTypes.STRING, 
            allowNull: true 
        },

        section2_image: { 
            type: DataTypes.STRING, 
            allowNull: true 
        },

        section2_buttonText: { 
            type: DataTypes.STRING, 
            allowNull: true 
        },

        section2_buttonLink: { 
            type: DataTypes.STRING, 
            allowNull: true 
        },



    // ── Section 3 ───────────────────────────────────────────────

        section3_title: { 
            type: DataTypes.STRING, 
            allowNull: true 
        },

        section3_desc: { 
            type: DataTypes.STRING, 
            allowNull: true 
        },

        // section2_price: { 
        //     type: DataTypes.STRING, 
        //     allowNull: true 
        // },

        // section2_strikePrice: { 
        //     type: DataTypes.STRING, 
        //     allowNull: true 
        // },

        section3_image: { 
            type: DataTypes.STRING, 
            allowNull: true 
        },



        // section2_buttonText: { 
        //     type: DataTypes.STRING, 
        //     allowNull: true 
        // },

        // section2_buttonLink: { 
        //     type: DataTypes.STRING, 
        //     allowNull: true 
        // },



        // ── Section 4 ───────────────────────────────────────────────

        section4_title: { 
            type: DataTypes.STRING, 
            allowNull: true 
        },

        section4_desc: { 
            type: DataTypes.STRING, 
            allowNull: true 
        },


        section4_image: { 
            type: DataTypes.STRING, 
            allowNull: true 
        },

        section4_buttonText: { 
            type: DataTypes.STRING, 
            allowNull: true 
        },

        section4_buttonLink: { 
            type: DataTypes.STRING, 
            allowNull: true 
        },


       // ── Section 5 ───────────────────────────────────────────────
        section5_title: { 
            type: DataTypes.STRING, 
            allowNull: true 
        },

        section5_desc: { 
            type: DataTypes.STRING, 
            allowNull: true 
        },

        section5_price: { 
            type: DataTypes.STRING, 
            allowNull: true 
        },

        section5_strikePrice: { 
            type: DataTypes.STRING, 
            allowNull: true 
        },

        section5_image: { 
            type: DataTypes.STRING, 
            allowNull: true 
        },

        section5_buttonText: { 
            type: DataTypes.STRING, 
            allowNull: true 
        },

        section5_buttonLink: { 
            type: DataTypes.STRING, 
            allowNull: true 
        },



        // ── Status ────────────────────────────────────────────────
        status: { 
            type: DataTypes.TINYINT, 
            allowNull: false, 
            defaultValue: 1 
        },


        // ── Audit ─────────────────────────────────────────────────
        created_by_id: { 
            type: DataTypes.INTEGER, 
            allowNull: true 
        },

        updated_by_id: { 
            type: DataTypes.INTEGER, 
            allowNull: true 
        },

        // ── Virtual ───────────────────────────────────────────────
        path: {
            type: DataTypes.VIRTUAL,
            get() {
                return `${process.env.URL}public/home/`;
            }
        }



    }, {
        timestamps: true,
        freezeTableName: true,
        tableName: 'heroCarouselAds',
    });

    return HeroCarouselAds;
};

module.exports = HeroCarouselAdsModel;