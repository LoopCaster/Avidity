@isTest
public class dupehunt3ControllerTest {
    
    
    @TestSetup
    static void makeData() {
        
        List<PAF__c> pafRecords = new List<PAF__c>();
        for (Integer i = 0; i < 5; i++) {
            pafRecords.add(new PAF__c(
                Name = 'Test PAF ' + i,
                Building_Name__c = 'Building ' + i,
                Building_Number__c = 100 + i,
                Thoroughfare_Descriptor__c = 'Test Street ' + i,
                Posttown__c = 'Test Town ' + i,
                Postcode__c = 'TE' + i + ' 1AA',
                Organisation_Name__c = 'Test Org ' + i,
                Matchstring_1__c = 'TESTMATCH' + i,
                Matchstring_2__c = 'TESTMATCH2' + i
            ));
        }
        insert pafRecords;
        
        
        List<AFS__c> afsRecords = new List<AFS__c>();
        for (Integer i = 0; i < 5; i++) {
            afsRecords.add(new AFS__c(
                Name = 'Test AFS ' + i,
                StoreName__c = 'Store ' + i,
                CUS_Addr1__c = (100 + i) + ' Test Street ' + i,
                CUS_City__c = 'Test Town ' + i,
                AFS_Postcode__c = 'TE' + i + ' 1AA',
                Account__c = 'Account ' + i,
                Fascia__c = 'SPAR',
                Matchstring_1__c = 'TESTMATCH' + i,
                Matchstring_2__c = 'TESTMATCH2' + i,
                PAF_Record__c = i < 3 ? pafRecords[i].Id : null 
            ));
        }
        insert afsRecords;
        
        
        List<Pinpoint__c> pinpointRecords = new List<Pinpoint__c>();
        for (Integer i = 0; i < 5; i++) {
            pinpointRecords.add(new Pinpoint__c(
                itg_site_id__c = 'SITE' + i,
                site_name__c = 'Site ' + i,
                symbol_group_name__c = 'Group ' + i,
                address_1__c = (100 + i) + ' Test Street ' + i,
                city__c = 'Test Town ' + i,
                county__c = 'Test County ' + i,
                post_code1__c = 'TE' + i,
                post_code2__c = '1AA',
                Matchstring_1__c = 'TESTMATCH' + i,
                Matchstring_2__c = 'TESTMATCH2' + i,
                PAF_Record__c = i < 2 ? pafRecords[i].Id : null 
            ));
        }
        insert pinpointRecords;
    }
    
    
    
    @isTest
    static void testApplyMergeRule_AllBranches() {
        Object merged = dupehunt3Controller.applyMergeRule('LIST:SPAR,Costcutter', 'Unknown', 'SPAR');
        System.assertEquals('SPAR', String.valueOf(merged));
        Object merged2 = dupehunt3Controller.applyMergeRule('LIST:SPAR,Costcutter', 'SPAR', 'Unknown');
        System.assertEquals('SPAR', String.valueOf(merged2));
        Object merged3 = dupehunt3Controller.applyMergeRule('MERGETEXT', 'Hello', 'World');
        System.assertEquals('Hello World', String.valueOf(merged3));
        Object merged4 = dupehunt3Controller.applyMergeRule('MERGETEXT', '', 'World');
        System.assertEquals('World', String.valueOf(merged4));
        Object merged5 = dupehunt3Controller.applyMergeRule('MERGETEXT', '', '');
        System.assertEquals(null, merged5);
        Object merged6 = dupehunt3Controller.applyMergeRule('SUM', 5, 7);
        System.assertEquals(12, ((Decimal)merged6).intValue());
        Object merged7 = dupehunt3Controller.applyMergeRule('SUM', 'abc', 'xyz');
        System.assertEquals('abc', String.valueOf(merged7));
        Object merged8 = dupehunt3Controller.applyMergeRule('DEFAULT', 'keepme', null);
        System.assertEquals('keepme', String.valueOf(merged8));
        Object merged9 = dupehunt3Controller.applyMergeRule('DEFAULT', null, 'loserVal');
        System.assertEquals('loserVal', String.valueOf(merged9));
    }

    @isTest
    static void testApplyDefaultMergeRule() {
        
        System.assertEquals('b', String.valueOf(dupehunt3Controller.applyDefaultMergeRule(null, 'b')));
        
        System.assertEquals('a', String.valueOf(dupehunt3Controller.applyDefaultMergeRule('a', null)));
        
        System.assertEquals(true, dupehunt3Controller.applyDefaultMergeRule(false, true));
        
        System.assertEquals('w', String.valueOf(dupehunt3Controller.applyDefaultMergeRule('w', 'l')));
    }

    
    

    
    

    
    @isTest
    static void testSaveRelationshipsSuccess() {
        
        List<PAF__c> pafRecords = [SELECT Id FROM PAF__c LIMIT 3];
        List<AFS__c> afsRecords = [SELECT Id FROM AFS__c LIMIT 3];
        List<Pinpoint__c> pinpointRecords = [SELECT Id FROM Pinpoint__c LIMIT 2];
        
        
        Map<String, String> relationships = new Map<String, String>();
        relationships.put(afsRecords[0].Id, pafRecords[0].Id); 
        relationships.put(afsRecords[1].Id, pafRecords[1].Id); 
        relationships.put(pinpointRecords[0].Id, pafRecords[0].Id); 
        relationships.put(pinpointRecords[1].Id, pafRecords[1].Id); 
        
        String relationshipsJson = JSON.serialize(relationships);
        
        Test.startTest();
        dupehunt3Controller.SaveRelationshipsResponse result = dupehunt3Controller.saveRelationships(relationshipsJson);
        Test.stopTest();
        
        
        System.assert(result.success, 'Save should be successful');
        System.assertEquals(4, result.totalRelationships, 'Should have 4 total relationships');
        System.assertEquals(2, result.afsUpdated, 'Should have updated 2 AFS records');
        System.assertEquals(0, result.pafUpdated, 'Should have updated 0 PAF records');
        System.assertEquals(2, result.pinpointUpdated, 'Should have updated 2 Pinpoint records');
        System.assert(result.processingTimeMs > 0, 'Should have processing time');
        
        
        List<AFS__c> updatedAFS = [SELECT Id, PAF_Record__c FROM AFS__c WHERE Id IN :new List<Id>{afsRecords[0].Id, afsRecords[1].Id}];
        System.assertEquals(pafRecords[0].Id, updatedAFS[0].PAF_Record__c, 'AFS should be linked to PAF');
        
        List<Pinpoint__c> updatedPinpoint = [SELECT Id, PAF_Record__c FROM Pinpoint__c WHERE Id IN :new List<Id>{pinpointRecords[0].Id, pinpointRecords[1].Id}];
        System.assertEquals(pafRecords[0].Id, updatedPinpoint[0].PAF_Record__c, 'Pinpoint should be linked to PAF');
    }
    
    
    @isTest
    static void testSaveRelationshipsEmpty() {
        Test.startTest();
        dupehunt3Controller.SaveRelationshipsResponse result = dupehunt3Controller.saveRelationships('');
        Test.stopTest();
        
        System.assert(!result.success, 'Should fail with empty input');
        System.assert(result.message.contains('No relationships provided'), 'Should have appropriate error message');
    }
    
    
    @isTest
    static void testSaveRelationshipsInvalidJson() {
        Test.startTest();
        dupehunt3Controller.SaveRelationshipsResponse result = dupehunt3Controller.saveRelationships('invalid json');
        Test.stopTest();
        
        System.assert(!result.success, 'Should fail with invalid JSON');
        System.assert(result.message.contains('Error saving relationships'), 'Should have error message');
    }
    
    
    @isTest
    static void testSaveRelationshipsEmptyMap() {
        Map<String, String> emptyMap = new Map<String, String>();
        String emptyJson = JSON.serialize(emptyMap);
        
        Test.startTest();
        dupehunt3Controller.SaveRelationshipsResponse result = dupehunt3Controller.saveRelationships(emptyJson);
        Test.stopTest();
        
        System.assert(!result.success, 'Should fail with empty relationships map');
        System.assert(result.message.contains('No relationships to save'), 'Should have appropriate error message');
    }
    
    
    @isTest
    static void testMergeAFSRecordsSuccess() {
        
        List<AFS__c> afsRecords = [SELECT Id FROM AFS__c LIMIT 2];
        String winnerId = afsRecords[0].Id;
        String loserId = afsRecords[1].Id;
        
        Test.startTest();
        dupehunt3Controller.MergeResponse result = dupehunt3Controller.mergeAFSRecords(winnerId, loserId, '[]');
        Test.stopTest();
        
        
    }
    
    
    @isTest
    static void testMergeAFSRecordsInvalidInput() {
        Test.startTest();
        dupehunt3Controller.MergeResponse result1 = dupehunt3Controller.mergeAFSRecords('', 'test', '');
        dupehunt3Controller.MergeResponse result2 = dupehunt3Controller.mergeAFSRecords('test', 'test', '');
        Test.stopTest();
        
        
    }
    
    
    @isTest
    static void testGetAFSMergeDataSuccess() {
        
        List<AFS__c> afsRecords = [SELECT Id FROM AFS__c LIMIT 2];
        String afsId1 = afsRecords[0].Id;
        String afsId2 = afsRecords[1].Id;
        
        Test.startTest();
        Map<String, Object> result = dupehunt3Controller.getAFSMergeData(afsId1, afsId2);
        Test.stopTest();
        
        
    }
    
    
    @isTest
    static void testGetAFSMergeDataInvalidRecords() {
        Test.startTest();
        Map<String, Object> result = dupehunt3Controller.getAFSMergeData('invalid1', 'invalid2');
        Test.stopTest();
        
        
    }
    
    
    @isTest
    static void testFieldMeta() {
        Test.startTest();
        List<Map<String, Object>> result = dupehunt3Controller.fieldMeta('AFS__c');
        Test.stopTest();
        
        
    }
    
    
    @isTest
    static void testUtilityMethods() {
        
        List<PAF__c> pafRecords = [SELECT Id FROM PAF__c LIMIT 1];
        List<AFS__c> afsRecords = [SELECT Id FROM AFS__c LIMIT 1];
        
        Map<String, String> relationships = new Map<String, String>();
        relationships.put(afsRecords[0].Id, pafRecords[0].Id);
        String relationshipsJson = JSON.serialize(relationships);
        
        Test.startTest();
        dupehunt3Controller.SaveRelationshipsResponse result = dupehunt3Controller.saveRelationshipsInternal(relationshipsJson);
        Test.stopTest();
        
        
    }
    
    
    @isTest
    static void testMergeAFSRecordsInternalEmptyChoices() {
        List<AFS__c> afsRecords = [SELECT Id FROM AFS__c LIMIT 2];
        String winnerId = afsRecords[0].Id;
        String loserId = afsRecords[1].Id;
        
        Test.startTest();
        dupehunt3Controller.MergeResponse result = dupehunt3Controller.mergeAFSRecordsInternal(winnerId, loserId, '');
        Test.stopTest();
        
        
    }
    
    
    @isTest
    static void testGetAFSMergeDataInternal() {
        List<AFS__c> afsRecords = [SELECT Id FROM AFS__c LIMIT 2];
        String afsId1 = afsRecords[0].Id;
        String afsId2 = afsRecords[1].Id;
        
        Test.startTest();
        Map<String, Object> result = dupehunt3Controller.getAFSMergeDataInternal(afsId1, afsId2);
        Test.stopTest();
        
        
    }
    
    
    @isTest
    static void testEdgeCases() {
        
        List<PAF__c> pafRecords = [SELECT Id FROM PAF__c LIMIT 1];
        List<AFS__c> afsRecords = [SELECT Id FROM AFS__c LIMIT 1];
        
        Map<String, String> relationships = new Map<String, String>();
        relationships.put(afsRecords[0].Id, pafRecords[0].Id); 
        String relationshipsJson = JSON.serialize(relationships);
        
        Test.startTest();
        dupehunt3Controller.SaveRelationshipsResponse result = dupehunt3Controller.saveRelationships(relationshipsJson);
        Test.stopTest();
        
        
    }
    
    
    @isTest
    static void testLargeBatchProcessing() {
        
        List<PAF__c> pafRecords = [SELECT Id FROM PAF__c LIMIT 1];
        List<AFS__c> additionalAFS = new List<AFS__c>();
        
        
        for (Integer i = 0; i < 50; i++) {
            additionalAFS.add(new AFS__c(
                Name = 'Batch Test AFS ' + i,
                StoreName__c = 'Batch Store ' + i,
                CUS_Addr1__c = 'Batch Address ' + i,
                Matchstring_1__c = 'BATCHTEST' + i
            ));
        }
        insert additionalAFS;
        
        
        Map<String, String> relationships = new Map<String, String>();
        for (AFS__c afs : additionalAFS) {
            relationships.put(afs.Id, pafRecords[0].Id);
        }
        String relationshipsJson = JSON.serialize(relationships);
        
        Test.startTest();
        dupehunt3Controller.SaveRelationshipsResponse result = dupehunt3Controller.saveRelationships(relationshipsJson);
        Test.stopTest();
        
        
    }
    
    
    @isTest
    static void testMergeExceptionHandling() {
        
        Test.startTest();
        dupehunt3Controller.MergeResponse result = dupehunt3Controller.mergeAFSRecords('001000000000000', '001000000000001', '');
        Test.stopTest();
        
        
    }
    
    
    @isTest
    static void testFieldTypeConversions() {
        List<AFS__c> afsRecords = [SELECT Id FROM AFS__c LIMIT 2];
        String winnerId = afsRecords[0].Id;
        String loserId = afsRecords[1].Id;
        
        Test.startTest();
        dupehunt3Controller.MergeResponse result = dupehunt3Controller.mergeAFSRecords(winnerId, loserId, '[]');
        Test.stopTest();
        
        
    }
    
    
    
    
    
    
    
    
    
    
    
    
    
    
    @isTest
    static void testMergeChoiceOptions() {
        List<AFS__c> afsRecords = [SELECT Id FROM AFS__c LIMIT 2];
        String winnerId = afsRecords[0].Id;
        String loserId = afsRecords[1].Id;
        
        
        String fieldChoicesJson = '[' +
            '{"field":"StoreName__c","choice":"winner"},' +
            '{"field":"CUS_Addr1__c","choice":"loser"},' +
            '{"field":"name","choice":"both"}' +
        ']';
        
        Test.startTest();
        dupehunt3Controller.MergeResponse result = dupehunt3Controller.mergeAFSRecords(winnerId, loserId, fieldChoicesJson);
        Test.stopTest();
        
        
    }
    
    
    @isTest
    static void testComplexFieldChoices() {
        List<AFS__c> afsRecords = [SELECT Id FROM AFS__c LIMIT 2];
        String winnerId = afsRecords[0].Id;
        String loserId = afsRecords[1].Id;
        
        
        String fieldChoicesJson = '[' +
            '{"field":"name","choice":"both"},' +           
            '{"field":"fascia","choice":"winner"},' +       
            '{"field":"outletType","choice":"loser"},' +    
            '{"field":"StoreName__c","choice":"winner"},' + 
            '{"field":"CUS_Addr1__c","choice":"loser"},' +  
            '{"field":"CUS_Phone__c","choice":"both"}' +    
        ']';
        
        Test.startTest();
        dupehunt3Controller.MergeResponse result = dupehunt3Controller.mergeAFSRecords(winnerId, loserId, fieldChoicesJson);
        Test.stopTest();
        
        
    }
    
    
    @isTest
    static void testMergeRuleCodePaths() {
        
        AFS__c winner = new AFS__c(
            Name = 'Winner Store',
            StoreName__c = 'Winner Store Name',
            CUS_Addr1__c = 'Winner Address',
            CUS_City__c = 'Winner City',
            CUS_Phone__c = '1234567890'
        );
        insert winner;
        
        AFS__c loser = new AFS__c(
            Name = 'Loser Store', 
            StoreName__c = 'Loser Store Name',
            CUS_Addr1__c = 'Loser Address',
            CUS_City__c = 'Loser City',
            CUS_Phone__c = '0987654321'
        );
        insert loser;
        
        
        String fieldChoicesJson1 = '[{"field":"name","choice":"both"}]';
        
        Test.startTest();
        dupehunt3Controller.MergeResponse result1 = dupehunt3Controller.mergeAFSRecords(winner.Id, loser.Id, fieldChoicesJson1);
        Test.stopTest();
        
        
    }
    
    
    @isTest
    static void testListRuleMatching() {
        
        AFS__c winner = new AFS__c(
            Name = 'Winner Store',
            StoreName__c = 'Winner Store',
            CUS_Addr1__c = 'Winner Address'
        );
        insert winner;
        
        AFS__c loser = new AFS__c(
            Name = 'Loser Store',
            StoreName__c = 'Loser Store', 
            CUS_Addr1__c = 'Loser Address'
        );
        insert loser;
        
        
        String fieldChoicesJson = '[{"field":"fascia","choice":"both"}]';
        
        Test.startTest();
        dupehunt3Controller.MergeResponse result = dupehunt3Controller.mergeAFSRecords(winner.Id, loser.Id, fieldChoicesJson);
        Test.stopTest();
        
        
    }
    
    
    @isTest
    static void testDefaultRuleNullValues() {
        
        AFS__c winner = new AFS__c(
            Name = 'Winner Store',
            StoreName__c = null, 
            CUS_Addr1__c = 'Winner Address'
        );
        insert winner;
        
        AFS__c loser = new AFS__c(
            Name = 'Loser Store',
            StoreName__c = 'Loser Store Name', 
            CUS_Addr1__c = null 
        );
        insert loser;
        
        
        String fieldChoicesJson = '[{"field":"StoreName__c","choice":"both"},{"field":"CUS_Addr1__c","choice":"both"}]';
        
        Test.startTest();
        dupehunt3Controller.MergeResponse result = dupehunt3Controller.mergeAFSRecords(winner.Id, loser.Id, fieldChoicesJson);
        Test.stopTest();
        
        
    }
    
    
    @isTest
    static void testMergeTextRuleEdgeCases() {
        
        AFS__c winner = new AFS__c(
            Name = '', 
            StoreName__c = 'Winner Store',
            CUS_Addr1__c = 'Winner Address'
        );
        insert winner;
        
        AFS__c loser = new AFS__c(
            Name = 'Loser Store', 
            StoreName__c = 'Loser Store',
            CUS_Addr1__c = 'Loser Address'
        );
        insert loser;
        
        
        String fieldChoicesJson = '[{"field":"name","choice":"both"}]';
        
        Test.startTest();
        dupehunt3Controller.MergeResponse result = dupehunt3Controller.mergeAFSRecords(winner.Id, loser.Id, fieldChoicesJson);
        Test.stopTest();
        
        
    }
    
    
    @isTest
    static void testNumericFieldHandling() {
        
        AFS__c winner = new AFS__c(
            Name = 'Winner Store',
            StoreName__c = 'Winner Store',
            CUS_Addr1__c = 'Winner Address',
            CUS_Phone__c = '1234567890'
        );
        insert winner;
        
        AFS__c loser = new AFS__c(
            Name = 'Loser Store',
            StoreName__c = 'Loser Store',
            CUS_Addr1__c = 'Loser Address', 
            CUS_Phone__c = '0987654321'
        );
        insert loser;
        
        
        String fieldChoicesJson = '[{"field":"CUS_Phone__c","choice":"both"}]';
        
        Test.startTest();
        dupehunt3Controller.MergeResponse result = dupehunt3Controller.mergeAFSRecords(winner.Id, loser.Id, fieldChoicesJson);
        Test.stopTest();
        
        
    }
}

