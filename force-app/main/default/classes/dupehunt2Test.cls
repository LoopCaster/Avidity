@isTest
public class dupehunt2Test {
    
    // Test data setup
    @TestSetup
    static void setupTestData() {
        // Create test PAF records
        List<PAF__c> pafRecords = new List<PAF__c>();
        for(Integer i = 0; i < 50; i++) {
            pafRecords.add(new PAF__c(
                Name = 'Test PAF ' + i,
                Building_Number__c = i + 100,
                Thoroughfare_Descriptor__c = 'Test Street ' + i,
                Posttown__c = 'Test Town',
                Postcode__c = 'TE' + String.valueOf(i).leftPad(2, '0') + ' 1AA',
                Matchstring_1__c = 'TESTSTREET' + String.valueOf(i).leftPad(3, '0'),
                Organisation_Name__c = 'Test Org ' + i
            ));
        }
        insert pafRecords;
        
        // Create test AFS records
        List<AFS__c> afsRecords = new List<AFS__c>();
        for(Integer i = 0; i < 100; i++) {
            afsRecords.add(new AFS__c(
                Name = 'Test AFS ' + i,
                CUS_Addr1__c = (i + 100) + ' Test Street ' + Math.mod(i, 50),
                CUS_City__c = 'Test Town',
                AFS_Postcode__c = 'TE' + String.valueOf(Math.mod(i, 50)).leftPad(2, '0') + ' 1AA',
                Account__c = 'Test Account ' + Math.mod(i, 10),
                Fascia__c = 'Test Fascia ' + Math.mod(i, 5),
                Matchstring_1__c = 'TESTSTREET' + String.valueOf(Math.mod(i, 50)).leftPad(3, '0')
            ));
        }
        insert afsRecords;
    }
    
    @isTest
    static void testSmallBatchDMLOperations() {
        Test.startTest();
        
        // Get test data
        List<PAF__c> pafRecords = [SELECT Id FROM PAF__c LIMIT 5];
        List<AFS__c> afsRecords = [SELECT Id FROM AFS__c LIMIT 10];
        
        // Build relationships map for controller
        Map<String, String> relationships = new Map<String, String>();
        for(Integer i = 0; i < afsRecords.size(); i++) {
            relationships.put(afsRecords[i].Id, pafRecords[Math.mod(i, pafRecords.size())].Id);
        }
        
        // Call actual controller method
        String relationshipsJson = JSON.serialize(relationships);
        dupehunt2Controller.SaveRelationshipsResponse result = dupehunt2Controller.saveRelationshipsInternal(relationshipsJson);
        
        Test.stopTest();
        
        // Verify controller response
        System.assert(result.success, 'Save operation should succeed: ' + result.message);
        System.assertEquals(relationships.size(), result.totalRelationships, 'Should process all relationships');
        System.assertEquals(afsRecords.size(), result.afsUpdated, 'Should update all AFS records');
        System.assertEquals(0, result.pafUpdated, 'Should not update PAF records in this test');
        System.assertEquals(1, result.chunksProcessed, 'Should process single chunk for small dataset');
        
        // Verify actual database changes
        List<AFS__c> updatedAFS = [SELECT Id, PAF_Record__c FROM AFS__c WHERE Id IN :afsRecords];
        for(AFS__c afs : updatedAFS) {
            System.assertNotEquals(null, afs.PAF_Record__c, 'PAF relationship should be set');
        }
        
        System.assertEquals(10, updatedAFS.size(), 'All AFS records should be updated');
    }
    
    @isTest
    static void testLargeBatchDMLOperations() {
        Test.startTest();
        
        // Create a larger dataset for chunking test
        List<PAF__c> additionalPAF = new List<PAF__c>();
        for(Integer i = 50; i < 100; i++) {
            additionalPAF.add(new PAF__c(
                Name = 'Additional PAF ' + i,
                Building_Number__c = i + 100,
                Thoroughfare_Descriptor__c = 'Additional Street ' + i,
                Posttown__c = 'Additional Town',
                Postcode__c = 'AD' + String.valueOf(i).leftPad(2, '0') + ' 1BB',
                Matchstring_1__c = 'ADDITIONALSTREET' + String.valueOf(i).leftPad(3, '0')
            ));
        }
        insert additionalPAF;
        
        List<AFS__c> additionalAFS = new List<AFS__c>();
        for(Integer i = 100; i < 250; i++) { // 150 additional records
            additionalAFS.add(new AFS__c(
                Name = 'Additional AFS ' + i,
                CUS_Addr1__c = (i + 100) + ' Additional Street',
                CUS_City__c = 'Additional Town',
                AFS_Postcode__c = 'AD' + String.valueOf(Math.mod(i, 50)).leftPad(2, '0') + ' 1BB',
                Account__c = 'Additional Account ' + Math.mod(i, 10),
                Fascia__c = 'Additional Fascia ' + Math.mod(i, 5),
                Matchstring_1__c = 'ADDITIONALSTREET' + String.valueOf(Math.mod(i, 50)).leftPad(3, '0')
            ));
        }
        insert additionalAFS;
        
        // Get all test data (should be 250 AFS records total)
        List<AFS__c> allAFS = [SELECT Id FROM AFS__c];
        List<PAF__c> allPAF = [SELECT Id FROM PAF__c];
        
        // Build relationships map for controller (large dataset)
        Map<String, String> relationships = new Map<String, String>();
        for(Integer i = 0; i < allAFS.size(); i++) {
            relationships.put(allAFS[i].Id, allPAF[Math.mod(i, allPAF.size())].Id);
        }
        
        // Call actual controller method
        String relationshipsJson = JSON.serialize(relationships);
        dupehunt2Controller.SaveRelationshipsResponse result = dupehunt2Controller.saveRelationshipsInternal(relationshipsJson);
        
        Test.stopTest();
        
        // Verify controller response for large dataset
        System.assert(result.success, 'Large batch save operation should succeed: ' + result.message);
        System.assertEquals(relationships.size(), result.totalRelationships, 'Should process all relationships');
        System.assertEquals(allAFS.size(), result.afsUpdated, 'Should update all AFS records');
        System.assertEquals(0, result.pafUpdated, 'Should not update PAF records in this test');
        
        // Verify chunking occurred (should be more than 1 chunk for 250+ records)
        System.assert(result.chunksProcessed > 1, 'Should process multiple chunks for large dataset');
        
        // Verify actual database changes
        List<AFS__c> updatedAFS = [SELECT Id, PAF_Record__c FROM AFS__c WHERE PAF_Record__c != null];
        System.assertEquals(allAFS.size(), updatedAFS.size(), 'All AFS records should have PAF relationships');
        
        // Verify chunking was necessary (more than 200 records)
        System.assert(allAFS.size() > 200, 'Should have more than 200 records to test chunking');
    }
    
    @isTest
    static void testErrorHandling() {
        Test.startTest();
        
        // Test 1: Empty relationships
        dupehunt2Controller.SaveRelationshipsResponse result1 = dupehunt2Controller.saveRelationshipsInternal('{}');
        System.assert(!result1.success, 'Empty relationships should fail');
        System.assert(result1.message.contains('No relationships'), 'Should get appropriate error message');
        
        // Test 2: Invalid JSON
        dupehunt2Controller.SaveRelationshipsResponse result2 = dupehunt2Controller.saveRelationshipsInternal('invalid json');
        System.assert(!result2.success, 'Invalid JSON should fail');
        
        // Test 3: Null input
        dupehunt2Controller.SaveRelationshipsResponse result3 = dupehunt2Controller.saveRelationshipsInternal(null);
        System.assert(!result3.success, 'Null input should fail');
        
        Test.stopTest();
    }
    
    @isTest
    static void testBulkAPISimulation() {
        Test.startTest();
        
        // Simulate the bulk query operations from the VF page
        List<PAF__c> pafResults = [
            SELECT Id, Building_Name__c, Building_Number__c, Thoroughfare_Descriptor__c, 
                   Posttown__c, Postcode__c, Organisation_Name__c, Matchstring_1__c
            FROM PAF__c 
            WHERE Matchstring_1__c != null 
            LIMIT 50000
        ];
        
        List<AFS__c> afsResults = [
            SELECT Id, CUS_Addr1__c, CUS_Addr2__c, CUS_City__c, AFS_Postcode__c,
                   Account__c, Fascia__c, Matchstring_1__c, PAF_Record__c
            FROM AFS__c 
            WHERE Matchstring_1__c != null 
            LIMIT 50000
        ];
        
        Test.stopTest();
        
        // Verify queries return expected data
        System.assert(pafResults.size() > 0, 'Should return PAF records');
        System.assert(afsResults.size() > 0, 'Should return AFS records');
        
        // Verify all records have matchstrings (per our WHERE clause)
        for(PAF__c paf : pafResults) {
            System.assertNotEquals(null, paf.Matchstring_1__c, 'PAF should have matchstring');
        }
        
        for(AFS__c afs : afsResults) {
            System.assertNotEquals(null, afs.Matchstring_1__c, 'AFS should have matchstring');
        }
        
        System.debug('PAF Records Retrieved: ' + pafResults.size());
        System.debug('AFS Records Retrieved: ' + afsResults.size());
    }
    
    @isTest
    static void testMatchstringJoinLogic() {
        Test.startTest();
        
        // Simulate the AlaSQL JOIN logic using SOQL
        List<AFS__c> afsRecords = [
            SELECT Id, CUS_Addr1__c, Account__c, Fascia__c, Matchstring_1__c, PAF_Record__c
            FROM AFS__c 
            WHERE Matchstring_1__c != null
        ];
        
        Test.stopTest();
        
        // This simulates finding matches between AFS and PAF records
        Integer matchCount = 0;
        for(AFS__c afs : afsRecords) {
            // In our test data, we should have matches
            String matchstring = afs.Matchstring_1__c;
            
            List<PAF__c> matchingPAF = [
                SELECT Id FROM PAF__c 
                WHERE Matchstring_1__c = :matchstring
            ];
            
            if(matchingPAF.size() > 0) {
                matchCount++;
            }
        }
        
        System.assert(matchCount > 0, 'Should find matching records');
        System.debug('Matching AFS-PAF pairs found: ' + matchCount);
    }
    
    @isTest
    static void testControllerPerformanceAndLimits() {
        Test.startTest();
        
        // Get test data
        List<PAF__c> pafRecords = [SELECT Id FROM PAF__c];
        List<AFS__c> afsRecords = [SELECT Id FROM AFS__c];
        
        // Measure governor limits before operation
        Integer startCPU = Limits.getCpuTime();
        Integer startDML = Limits.getDmlStatements();
        
        // Build relationships map
        Map<String, String> relationships = new Map<String, String>();
        for(Integer i = 0; i < afsRecords.size(); i++) {
            relationships.put(afsRecords[i].Id, pafRecords[Math.mod(i, pafRecords.size())].Id);
        }
        
        // Call controller method and measure performance
        String relationshipsJson = JSON.serialize(relationships);
        dupehunt2Controller.SaveRelationshipsResponse result = dupehunt2Controller.saveRelationshipsInternal(relationshipsJson);
        
        Integer endCPU = Limits.getCpuTime();
        Integer endDML = Limits.getDmlStatements();
        
        Test.stopTest();
        
        // Verify success
        System.assert(result.success, 'Performance test should succeed: ' + result.message);
        
        // Performance assertions
        Integer cpuUsed = endCPU - startCPU;
        Integer dmlUsed = endDML - startDML;
        
        System.debug('CPU Time Used: ' + cpuUsed + 'ms');
        System.debug('DML Statements Used: ' + dmlUsed);
        System.debug('Records Processed: ' + relationships.size());
        System.debug('Processing Time (Controller): ' + result.processingTimeMs + 'ms');
        
        // Verify we stayed within limits
        System.assert(cpuUsed < 10000, 'Should use less than 10 seconds CPU time');
        System.assert(result.processingTimeMs > 0, 'Should report processing time');
        System.assert(result.chunksProcessed > 0, 'Should process at least one chunk');
        
        // Verify all relationships were saved
        List<AFS__c> savedRecords = [SELECT Id, PAF_Record__c FROM AFS__c WHERE PAF_Record__c != null];
        System.assertEquals(relationships.size(), savedRecords.size(), 'All relationships should be saved');
    }
    
   
    @isTest
    static void testMixedRelationshipTypes() {
        Test.startTest();
        
        // Get test data
        List<PAF__c> pafRecords = [SELECT Id FROM PAF__c LIMIT 10];
        List<AFS__c> afsRecords = [SELECT Id FROM AFS__c LIMIT 10];
        
        // Build mixed relationships (AFS->PAF and PAF->PAF)
        Map<String, String> relationships = new Map<String, String>();
        
        // AFS to PAF relationships
        for(Integer i = 0; i < Math.min(5, afsRecords.size()); i++) {
            relationships.put(afsRecords[i].Id, pafRecords[i].Id);
        }
        
        // PAF to PAF relationships
        for(Integer i = 1; i < Math.min(5, pafRecords.size()); i++) {
            relationships.put(pafRecords[i].Id, pafRecords[0].Id); // Parent to first PAF
        }
        
        // Call controller method
        String relationshipsJson = JSON.serialize(relationships);
        dupehunt2Controller.SaveRelationshipsResponse result = dupehunt2Controller.saveRelationshipsInternal(relationshipsJson);
        
        Test.stopTest();
        
        // Verify mixed relationship handling
        System.assert(result.success, 'Mixed relationship save should succeed: ' + result.message);
        System.assertEquals(relationships.size(), result.totalRelationships, 'Should process all relationships');
        System.assert(result.afsUpdated > 0, 'Should update some AFS records');
        System.assert(result.pafUpdated > 0, 'Should update some PAF records');
        
        // Verify actual database changes
        List<AFS__c> updatedAFS = [SELECT Id, PAF_Record__c FROM AFS__c WHERE PAF_Record__c != null];
        List<PAF__c> updatedPAF = [SELECT Id, PAF_Record__c FROM PAF__c WHERE PAF_Record__c != null];
        
        System.assert(updatedAFS.size() > 0, 'Should have updated AFS records');
        System.assert(updatedPAF.size() > 0, 'Should have updated PAF records');
    }
}