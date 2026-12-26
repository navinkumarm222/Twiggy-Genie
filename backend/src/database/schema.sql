
-- =========================================
-- 1. RESTAURANTS
-- =========================================

CREATE TABLE restaurants (
    id VARCHAR(8) PRIMARY KEY,

    name VARCHAR(75) NOT NULL,
    city VARCHAR(30) NOT NULL,
    cuisine VARCHAR(30) NOT NULL,
    description TEXT,

    lat DOUBLE PRECISION NOT NULL,
    lng DOUBLE PRECISION NOT NULL,

    rating NUMERIC(2,1)
        CHECK (rating BETWEEN 0 AND 5),

    open_hours TEXT,
    is_open BOOLEAN NOT NULL DEFAULT TRUE,

    price_band SMALLINT
        CHECK (price_band BETWEEN 1 AND 4),

    created_at TIMESTAMPTZ DEFAULT NOW(),

    CONSTRAINT valid_latitude
        CHECK (lat BETWEEN -90 AND 90),

    CONSTRAINT valid_longitude
        CHECK (lng BETWEEN -180 AND 180)
);


-- =========================================
-- 2. DISHES
-- =========================================

CREATE TABLE dishes (
    id VARCHAR(8) PRIMARY KEY,

    restaurant_id VARCHAR(8) NOT NULL,

    name VARCHAR(75) NOT NULL,

    veg_type VARCHAR(10) NOT NULL
        CHECK (veg_type IN ('veg', 'egg', 'nonveg')),

    jain_friendly BOOLEAN NOT NULL DEFAULT FALSE,

    spice_level SMALLINT
        CHECK (spice_level BETWEEN 0 AND 5),

    allergens TEXT[] NOT NULL DEFAULT '{}',

    price NUMERIC(10,2) NOT NULL
        CHECK (price > 0),

    prep_minutes INTEGER NOT NULL
        CHECK (prep_minutes > 0),

    rating NUMERIC(2,1)
        CHECK (rating BETWEEN 0 AND 5),

    created_at TIMESTAMPTZ DEFAULT NOW(),

    CONSTRAINT fk_restaurant
        FOREIGN KEY (restaurant_id)
        REFERENCES restaurants(id)
        ON DELETE CASCADE
);


-- =========================================
-- 3. INDEXES
-- =========================================

CREATE INDEX idx_restaurants_city
    ON restaurants(city);

CREATE INDEX idx_restaurants_cuisine
    ON restaurants(cuisine);

CREATE INDEX idx_restaurants_open
    ON restaurants(is_open);

CREATE INDEX idx_dishes_restaurant
    ON dishes(restaurant_id);

CREATE INDEX idx_dishes_veg_type
    ON dishes(veg_type);

CREATE INDEX idx_dishes_jain
    ON dishes(jain_friendly);

CREATE INDEX idx_dishes_price
    ON dishes(price);

CREATE INDEX idx_dishes_allergens
    ON dishes USING GIN(allergens);






-- ###########################################################################





-- ===========================================
-- 4. USERS
-- ===========================================



CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    email VARCHAR(255) NOT NULL,

    password_hash TEXT NOT NULL,

    name VARCHAR(50) NOT NULL,

    address TEXT,

    city VARCHAR(40) NOT NULL,

    dietary VARCHAR(30) NOT NULL
        CHECK (dietary IN ('veg', 'nonveg', 'jain', 'eggetarian')),

    allergens TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],

    default_budget NUMERIC(10,2) NOT NULL DEFAULT 500
        CHECK (default_budget >= 0),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    deleted_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX unique_active_email
ON users (LOWER(email))
WHERE deleted_at IS NULL;







-- ===========================================
-- 5. AUTH_TOKENS
-- ===========================================


CREATE TABLE auth_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    user_id UUID NOT NULL
        REFERENCES users(id)
        ON DELETE CASCADE,

    token_hash TEXT NOT NULL UNIQUE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    expires_at TIMESTAMPTZ NOT NULL,

    CHECK (expires_at > created_at)
);

CREATE INDEX idx_auth_tokens_user_id
ON auth_tokens(user_id);
