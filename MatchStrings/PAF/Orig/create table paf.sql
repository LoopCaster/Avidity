-- sqlite3 paf2.sqlite
-- starts sqlite with the given file

create table paf (
    "Postcode" VARCHAR(8),
    "Post Town" VARCHAR(30), 
    "Dependent Locality" VARCHAR(35),
    "Double Dependent Locality" VARCHAR(35),
    "Thoroughfare & Descriptor" VARCHAR(80),
    "Dependent Thoroughfare & Descriptor" VARCHAR(80),
    "Building Number" INT,
    "Building Name" VARCHAR(50),
    "Sub Building Name" VARCHAR(30),
    "PO Box" VARCHAR(6),
    "Department Name" VARCHAR(60),
    "Organisation Name" VARCHAR(60),
    "UDPRN" INT,
    "Postcode Type" VARCHAR(1),
    "SU Organisation Indicator" VARCHAR(1),
    "Delivery Point Suffix" VARCHAR(2)
);
CREATE UNIQUE INDEX "paf_udprn" ON "paf" (
	"UDPRN"
);

.mode csv
.import 'CSV PAF/CSV PAF.csv' paf
SELECT COUNT(*) FROM paf; -- 32,042,876

SELECT COUNT(*) FROM paf WHERE "Organisation Name" NOT NULL AND "Organisation Name" != '';
-- 1,337,740

.headers on
.mode csv
.once PAFdata1.csv
SELECT "Postcode",
    "Post Town", 
    "Dependent Locality",
    "Double Dependent Locality",
    "Thoroughfare & Descriptor",
    "Dependent Thoroughfare & Descriptor",
    "Building Number",
    "Building Name",
    "Sub Building Name",
    "PO Box",
    "Department Name",
    "Organisation Name",
    "UDPRN",
    "Postcode Type",
    "SU Organisation Indicator",
    "Delivery Point Suffix"
    FROM paf WHERE "Organisation Name" NOT NULL AND "Organisation Name" != '';

.quit