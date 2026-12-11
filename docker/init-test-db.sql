-- Runs once, on the first start of an empty Postgres volume.
-- The development database "ticketing" is created by POSTGRES_DB.
CREATE DATABASE ticketing_test OWNER ticketing;
