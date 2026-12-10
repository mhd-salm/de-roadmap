// Sample "shop" database used by every example and challenge in the roadmap.
export const SEED_SQL = `
CREATE TABLE customers (
  customer_id  SERIAL PRIMARY KEY,
  first_name   TEXT NOT NULL,
  last_name    TEXT NOT NULL,
  email        TEXT UNIQUE,
  city         TEXT,
  country      TEXT NOT NULL,
  signup_date  DATE NOT NULL
);

CREATE TABLE products (
  product_id  SERIAL PRIMARY KEY,
  name        TEXT NOT NULL,
  category    TEXT NOT NULL,
  price       NUMERIC(10,2) NOT NULL CHECK (price >= 0),
  stock       INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE orders (
  order_id     SERIAL PRIMARY KEY,
  customer_id  INTEGER NOT NULL REFERENCES customers(customer_id),
  order_date   DATE NOT NULL,
  status       TEXT NOT NULL CHECK (status IN ('pending','shipped','delivered','cancelled'))
);

CREATE TABLE order_items (
  order_id    INTEGER NOT NULL REFERENCES orders(order_id) ON DELETE CASCADE,
  product_id  INTEGER NOT NULL REFERENCES products(product_id),
  quantity    INTEGER NOT NULL CHECK (quantity > 0),
  unit_price  NUMERIC(10,2) NOT NULL,
  PRIMARY KEY (order_id, product_id)
);

CREATE TABLE employees (
  employee_id  SERIAL PRIMARY KEY,
  name         TEXT NOT NULL,
  department   TEXT NOT NULL,
  manager_id   INTEGER REFERENCES employees(employee_id),
  salary       NUMERIC(10,2) NOT NULL,
  hire_date    DATE NOT NULL
);

INSERT INTO customers (first_name, last_name, email, city, country, signup_date) VALUES
  ('Alice','Johnson','alice@example.com','New York','USA','2023-01-15'),
  ('Bob','Smith','bob@example.com','London','UK','2023-02-03'),
  ('Carla','Gomez','carla@example.com','Madrid','Spain','2023-02-20'),
  ('David','Lee','david@example.com','Toronto','Canada','2023-03-11'),
  ('Emma','Brown','emma@example.com','London','UK','2023-04-02'),
  ('Farid','Khan',NULL,'Dubai','UAE','2023-05-19'),
  ('Grace','Kim','grace@example.com','Seoul','South Korea','2023-06-07'),
  ('Hiro','Tanaka','hiro@example.com','Tokyo','Japan','2023-07-23'),
  ('Isla','Murphy','isla@example.com','Dublin','Ireland','2023-08-14'),
  ('Jack','Wilson','jack@example.com',NULL,'USA','2023-09-30'),
  ('Karim','Haddad','karim@example.com','Paris','France','2023-11-05'),
  ('Lena','Fischer','lena@example.com','Berlin','Germany','2024-01-12'),
  ('Mateo','Rossi','mateo@example.com','Rome','Italy','2024-02-28'),
  ('Nora','Ali','nora@example.com','Chicago','USA','2024-03-17'),
  ('Omar','Saleh','omar@example.com',NULL,'UAE','2024-04-09');

INSERT INTO products (name, category, price, stock) VALUES
  ('Wireless Mouse','Electronics',24.99,150),
  ('Mechanical Keyboard','Electronics',89.50,60),
  ('USB-C Hub','Electronics',39.00,0),
  ('27-inch Monitor','Electronics',279.99,25),
  ('Desk Lamp','Home',32.00,80),
  ('Office Chair','Furniture',199.00,15),
  ('Standing Desk','Furniture',449.00,8),
  ('Notebook Pack','Stationery',12.50,300),
  ('Gel Pens (10)','Stationery',8.99,500),
  ('Coffee Mug','Home',14.00,120),
  ('Noise-Cancelling Headphones','Electronics',199.00,30),
  ('Plant Pot','Home',18.75,0);

INSERT INTO orders (customer_id, order_date, status) VALUES
  (1,'2024-01-05','delivered'),
  (2,'2024-01-12','delivered'),
  (1,'2024-02-02','delivered'),
  (3,'2024-02-14','delivered'),
  (4,'2024-02-20','cancelled'),
  (5,'2024-03-01','delivered'),
  (6,'2024-03-15','shipped'),
  (7,'2024-03-22','delivered'),
  (2,'2024-04-03','delivered'),
  (8,'2024-04-18','shipped'),
  (9,'2024-05-06','delivered'),
  (10,'2024-05-21','pending'),
  (11,'2024-06-02','delivered'),
  (12,'2024-06-15','shipped'),
  (1,'2024-07-04','pending'),
  (14,'2024-07-19','delivered'),
  (5,'2024-08-08','cancelled'),
  (3,'2024-08-30','delivered'),
  (7,'2024-09-12','pending'),
  (2,'2024-10-01','shipped');

INSERT INTO order_items (order_id, product_id, quantity, unit_price) VALUES
  (1,1,2,24.99),(1,8,3,12.50),
  (2,2,1,89.50),
  (3,4,1,279.99),(3,3,1,39.00),
  (4,6,1,199.00),(4,5,2,32.00),
  (5,7,1,449.00),
  (6,11,1,189.00),(6,10,4,14.00),
  (7,1,1,24.99),(7,9,5,8.99),
  (8,2,1,89.50),(8,1,1,24.99),(8,3,2,39.00),
  (9,8,10,12.50),
  (10,4,2,279.99),
  (11,5,1,32.00),(11,10,2,14.00),
  (12,6,2,199.00),
  (13,11,1,199.00),(13,9,2,8.99),
  (14,7,1,449.00),(14,6,1,199.00),
  (15,10,1,14.00),
  (16,2,1,85.00),(16,1,1,24.99),
  (17,8,4,12.50),
  (18,4,1,279.99),
  (19,9,3,8.99),(19,5,1,32.00),
  (20,11,1,199.00),(20,3,1,39.00);

INSERT INTO employees (name, department, manager_id, salary, hire_date) VALUES
  ('Sarah Chen','Executive',NULL,250000,'2015-03-01'),
  ('Michael Ross','Engineering',1,180000,'2016-06-15'),
  ('Priya Patel','Sales',1,150000,'2017-01-10'),
  ('Tom Becker','Engineering',2,120000,'2018-09-03'),
  ('Aisha Bello','Engineering',2,125000,'2019-04-22'),
  ('Liam Walsh','Engineering',4,95000,'2021-02-01'),
  ('Sofia Rossi','Sales',3,90000,'2020-07-13'),
  ('Noah Davis','Sales',3,85000,'2022-01-17'),
  ('Mia Wong','Support',1,70000,'2021-11-08'),
  ('Lucas Martin','Support',9,60000,'2023-05-30'),
  ('Zara Ahmed','Engineering',4,98000,'2023-08-21');
`;

export const SCHEMA_SUMMARY = `
customers   (customer_id, first_name, last_name, email, city, country, signup_date)
products    (product_id, name, category, price, stock)
orders      (order_id, customer_id → customers, order_date, status)
order_items (order_id → orders, product_id → products, quantity, unit_price)
employees   (employee_id, name, department, manager_id → employees, salary, hire_date)`.trim();
