-- Storefront merchandising: combos, key ingredients, offer banners, blog, enquiries
-- and richer product-page fields (tagline, badge, benefits, suitability, FAQs).

ALTER TABLE products
  ADD COLUMN tagline VARCHAR(160) NULL AFTER short_description,
  ADD COLUMN badge VARCHAR(30) NULL AFTER tagline,
  ADD COLUMN is_combo TINYINT(1) NOT NULL DEFAULT 0 AFTER is_new_arrival,
  ADD COLUMN key_benefits TEXT NULL AFTER usage_instructions,
  ADD COLUMN suitable_for TEXT NULL AFTER key_benefits,
  ADD COLUMN faqs JSON NULL AFTER suitable_for,
  ADD KEY idx_products_combo (is_combo, status);

-- A combo is an ordinary product (own price, stock and SKU) that lists the products it contains.
CREATE TABLE IF NOT EXISTS combo_items (
  combo_id INT UNSIGNED NOT NULL,
  product_id INT UNSIGNED NOT NULL,
  quantity INT UNSIGNED NOT NULL DEFAULT 1,
  sort_order INT NOT NULL DEFAULT 0,
  PRIMARY KEY (combo_id, product_id),
  KEY idx_combo_items_product (product_id),
  CONSTRAINT fk_ci_combo FOREIGN KEY (combo_id) REFERENCES products(id) ON DELETE CASCADE,
  CONSTRAINT fk_ci_item FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS ingredients (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  slug VARCHAR(120) NOT NULL,
  description TEXT NULL,
  image_url VARCHAR(500) NULL,
  sort_order INT NOT NULL DEFAULT 0,
  is_visible TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_ingredients_slug (slug)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS product_ingredients (
  product_id INT UNSIGNED NOT NULL,
  ingredient_id INT UNSIGNED NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  PRIMARY KEY (product_id, ingredient_id),
  KEY idx_pi_ingredient (ingredient_id),
  CONSTRAINT fk_ping_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
  CONSTRAINT fk_ping_ingredient FOREIGN KEY (ingredient_id) REFERENCES ingredients(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Offer / hero banners managed from the admin.
CREATE TABLE IF NOT EXISTS banners (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  placement ENUM('home_hero','home_mid','offers') NOT NULL DEFAULT 'home_hero',
  title VARCHAR(120) NOT NULL DEFAULT '',
  subtitle VARCHAR(240) NOT NULL DEFAULT '',
  eyebrow VARCHAR(60) NOT NULL DEFAULT '',
  cta_label VARCHAR(40) NOT NULL DEFAULT '',
  href VARCHAR(300) NOT NULL DEFAULT '',
  image_url VARCHAR(500) NOT NULL DEFAULT '',
  mobile_image_url VARCHAR(500) NOT NULL DEFAULT '',
  theme ENUM('light','dark') NOT NULL DEFAULT 'light',
  sort_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  starts_at DATETIME NULL,
  ends_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_banners_placement (placement, is_active, sort_order)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS blog_posts (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(160) NOT NULL,
  slug VARCHAR(180) NOT NULL,
  excerpt VARCHAR(400) NOT NULL DEFAULT '',
  body_html MEDIUMTEXT NOT NULL,
  cover_image_url VARCHAR(500) NOT NULL DEFAULT '',
  author_name VARCHAR(100) NOT NULL DEFAULT '',
  status ENUM('draft','published') NOT NULL DEFAULT 'draft',
  published_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_blog_slug (slug),
  KEY idx_blog_status (status, published_at)
) ENGINE=InnoDB;

-- Contact-us and distributor enquiries from the storefront.
CREATE TABLE IF NOT EXISTS enquiries (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  type ENUM('contact','distributor') NOT NULL,
  name VARCHAR(150) NOT NULL,
  email VARCHAR(255) NOT NULL,
  phone VARCHAR(20) NOT NULL DEFAULT '',
  city VARCHAR(100) NOT NULL DEFAULT '',
  subject VARCHAR(160) NOT NULL DEFAULT '',
  message TEXT NOT NULL,
  status ENUM('new','in_progress','resolved') NOT NULL DEFAULT 'new',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_enquiries_status (status, created_at)
) ENGINE=InnoDB;
