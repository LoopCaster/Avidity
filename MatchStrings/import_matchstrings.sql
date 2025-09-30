create table matchstrings (
    "Source" CHAR(3),
    "Linky" CHAR(18),
    "ID18" CHAR(18),
    "SourceID" VARCHAR(15),
    "Matchstring01" VARCHAR(255),
    "Matchstring02" VARCHAR(255),
    "Matchstring03" VARCHAR(255),
    "Matchstring04" VARCHAR(255),
    "Matchstring05" VARCHAR(255),
    "Matchstring06" VARCHAR(255),
    "Matchstring07" VARCHAR(255),
    "Matchstring08" VARCHAR(255),
    "Matchstring09" VARCHAR(255),
    "Matchstring10" VARCHAR(255),
    "Matchstring11" VARCHAR(255),
    "Matchstring12" VARCHAR(255),
    "Matchstring13" VARCHAR(255),
    "Matchstring14" VARCHAR(255),
    "Matchstring15" VARCHAR(255),
    "Matchstring16" VARCHAR(255),
    "Matchstring17" VARCHAR(255),
    "Matchstring18" VARCHAR(255)
);
CREATE UNIQUE INDEX "matchstrings_ID18" ON "matchstrings" (
	"ID18"
);

.mode csv
.import --skip 1 'example matchstrings export.csv' matchstrings
-- SELECT COUNT(*) FROM paf; -- 32,042,876

-- SELECT COUNT(*) FROM paf WHERE "Organisation Name" NOT NULL AND "Organisation Name" != '';
-- -- 1,337,740

-- .headers on
-- .mode csv
-- .once PAFdata1.csv
-- SELECT "Postcode",
--     "Post Town", 
--     "Dependent Locality",
--     "Double Dependent Locality",
--     "Thoroughfare & Descriptor",
--     "Dependent Thoroughfare & Descriptor",
--     "Building Number",
--     "Building Name",
--     "Sub Building Name",
--     "PO Box",
--     "Department Name",
--     "Organisation Name",
--     "UDPRN",
--     "Postcode Type",
--     "SU Organisation Indicator",
--     "Delivery Point Suffix"
--     FROM paf WHERE "Organisation Name" NOT NULL AND "Organisation Name" != '';

-- .quit