public with sharing class dupehunt3Controller {
    
    
    private static final String CUSTOMER_OBJECT = 'AFS__c';
    private static final String ADDRESS_OBJECT = 'PAF__c';
    private static final String PINPOINT_OBJECT = 'Pinpoint__c';
    private static final String MERGE_HISTORY_OBJECT = 'AFS_Merge_History__c';
    
    
    private static final Map<String, String> CUSTOMER_FIELDS = new Map<String, String>{
        'name' => 'CUS_Name3__c',
        'email' => 'CUS_Email__c',
        'phone' => 'CUS_Phone__c',
        'mobile' => 'CUS_Mobile__c',
        'address1' => 'CUS_Addr1__c',
        'address2' => 'CUS_Addr2__c',
        'city' => 'CUS_City__c',
        'state' => 'CUS_State__c',
        'country' => 'CUS_Country__c',
        'postcode' => 'AFS_Postcode__c',
        'fascia' => 'Fascia__c',
        'storeName' => 'StoreName__c',
        'outletType' => 'Outlet_Type__c',
        'sector' => 'Sector__c',
        'addressReference' => 'PAF_Record__c'
    };
    
    
    private static final Map<String, String> PINPOINT_FIELDS = new Map<String, String>{
        'siteName' => 'site_name__c',
        'siteId' => 'itg_site_id__c',
        'symbolGroup' => 'symbol_group_name__c',
        'address1' => 'address_1__c',
        'address2' => 'address_2__c',
        'address3' => 'address_3__c',
        'city' => 'city__c',
        'county' => 'county__c',
        'postcode1' => 'post_code1__c',
        'postcode2' => 'post_code2__c',
        'region' => 'region__c',
        'addressReference' => 'PAF_Record__c'
    };
    
    
    private static final Map<String, String> MERGE_RULES = new Map<String, String>{
        'name' => 'MERGETEXT',
        'email' => 'DEFAULT',
        'phone' => 'DEFAULT',
        'mobile' => 'DEFAULT',
        'fascia' => 'LIST:SPAR,Costcutter,Premier,LONDIS,Family Shopper',
        'address1' => 'DEFAULT',
        'address2' => 'DEFAULT',
        'city' => 'DEFAULT',
        'state' => 'DEFAULT',
        'country' => 'DEFAULT',
        'storeName' => 'DEFAULT',
        'outletType' => 'LIST:Convenience,Supermarket,Petrol Station,Other',
        'sector' => 'LIST:Retail,Wholesale,Independent,Corporate'
    };
    
    
    private static final Set<String> SYSTEM_FIELDS = new Set<String>{
        'Id', 'CreatedDate', 'CreatedById', 'LastModifiedDate', 
        'LastModifiedById', 'SystemModstamp', 'OwnerId', 'IsDeleted',
        'LastActivityDate', 'LastReferencedDate', 'LastViewedDate', 'CurrencyIsoCode'
    };
    
    private static final Integer DML_CHUNK_SIZE = 200;
    
    
    
    
    
    
    private static List<Map<String, Object>> queryRecords(String objectName, List<String> fields, String whereClause) {
        try {
            String soql = 'SELECT ' + String.join(fields, ',') + ' FROM ' + objectName;
            if (!String.isBlank(whereClause)) {
                soql += ' WHERE ' + whereClause;
            }
            
            List<SObject> records = Database.query(soql);
            List<Map<String, Object>> result = new List<Map<String, Object>>();
            
            for (SObject record : records) {
                Map<String, Object> recordMap = new Map<String, Object>();
                for (String field : fields) {
                    recordMap.put(field, record.get(field));
                }
                recordMap.put('Id', record.Id); 
                result.add(recordMap);
            }
            
            return result;
        } catch (Exception e) {
            throw new MatchstringException('Query failed for ' + objectName + ': ' + e.getMessage());
        }
    }
    
    
    private static Map<String, Object> getObjectMetadata(String objectName) {
        try {
            Schema.SObjectType objectType = Schema.getGlobalDescribe().get(objectName);
            if (objectType == null) {
                throw new MatchstringException('Object not found: ' + objectName);
            }
            
            Schema.DescribeSObjectResult objectDescribe = objectType.getDescribe();
            Map<String, Object> metadata = new Map<String, Object>();
            metadata.put('name', objectName);
            metadata.put('label', objectDescribe.getLabel());
            
            Map<String, Map<String, Object>> fieldsMap = new Map<String, Map<String, Object>>();
            Map<String, Schema.SObjectField> fieldMap = objectDescribe.fields.getMap();
            
            for (String fieldName : fieldMap.keySet()) {
                Schema.DescribeFieldResult fieldDescribe = fieldMap.get(fieldName).getDescribe();
                
                Map<String, Object> fieldMeta = new Map<String, Object>{
                    'name' => fieldDescribe.getName(),
                    'label' => fieldDescribe.getLabel(),
                    'type' => fieldDescribe.getType().name(),
                    'isUpdateable' => fieldDescribe.isUpdateable(),
                    'isAccessible' => fieldDescribe.isAccessible(),
                    'isCalculated' => fieldDescribe.isCalculated()
                };
                
                fieldsMap.put(fieldName.toLowerCase(), fieldMeta);
            }
            
            metadata.put('fields', fieldsMap);
            return metadata;
        } catch (Exception e) {
            throw new MatchstringException('Failed to get metadata for ' + objectName + ': ' + e.getMessage());
        }
    }
    
    
    private static void updateRecord(String objectName, Map<String, Object> recordData) {
        try {
            SObject sObj = Schema.getGlobalDescribe().get(objectName).newSObject();
            
            for (String fieldName : recordData.keySet()) {
                sObj.put(fieldName, recordData.get(fieldName));
            }
            
            update sObj;
        } catch (Exception e) {
            throw new MatchstringException('Failed to update ' + objectName + ' record: ' + e.getMessage());
        }
    }
    
    
    private static void deleteRecord(String objectName, String recordId) {
        try {
            SObject sObj = Schema.getGlobalDescribe().get(objectName).newSObject();
            sObj.Id = recordId;
            delete sObj;
        } catch (Exception e) {
            throw new MatchstringException('Failed to delete ' + objectName + ' record: ' + e.getMessage());
        }
    }
    
    
    private static Boolean isRecordOfType(String recordId, String objectName) {
        if (String.isBlank(recordId) || recordId.length() < 3) {
            return false;
        }
        
        try {
            Schema.SObjectType objectType = Schema.getGlobalDescribe().get(objectName);
            if (objectType != null) {
                String keyPrefix = objectType.getDescribe().getKeyPrefix();
                return recordId.startsWith(keyPrefix);
            }
        } catch (Exception e) {
            
        }
        
        return false;
    }
    
    
    private static String getFieldName(String logicalField, String objectType) {
        if (objectType == CUSTOMER_OBJECT) {
            return CUSTOMER_FIELDS.get(logicalField);
        } else if (objectType == PINPOINT_OBJECT) {
            return PINPOINT_FIELDS.get(logicalField);
        }
        return null;
    }
    
    
    private static String getMergeRule(String logicalField) {
        return MERGE_RULES.get(logicalField) != null ? MERGE_RULES.get(logicalField) : 'DEFAULT';
    }
    
    
    private static Boolean isSystemField(String fieldName) {
        return SYSTEM_FIELDS.contains(fieldName);
    }
    
    
    public class SaveRelationshipsResponse {
        @AuraEnabled public Boolean success { get; set; }
        @AuraEnabled public String message { get; set; }
        @AuraEnabled public Integer totalRelationships { get; set; }
        @AuraEnabled public Integer afsUpdated { get; set; }
        @AuraEnabled public Integer pafUpdated { get; set; }
        @AuraEnabled public Integer pinpointUpdated { get; set; }
        @AuraEnabled public Integer chunksProcessed { get; set; }
        @AuraEnabled public Long processingTimeMs { get; set; }
        
        public SaveRelationshipsResponse() {
            this.success = false;
        }
    }
    
    
    public class MatchstringException extends Exception {}
    
    
    public class MergeResponse {
        @AuraEnabled public Boolean success { get; set; }
        @AuraEnabled public String message { get; set; }
        @AuraEnabled public String winnerId { get; set; }
        @AuraEnabled public String loserId { get; set; }
        @AuraEnabled public String mergeHistoryId { get; set; }
        @AuraEnabled public Integer childrenReparented { get; set; }
        @AuraEnabled public Long processingTimeMs { get; set; }
        
        public MergeResponse() {
            this.success = false;
        }
    }
    
    
    public class FieldChoice {
        @AuraEnabled public String fieldName { get; set; }
        @AuraEnabled public String value { get; set; }
        @AuraEnabled public String source { get; set; } 
    }
    
    
    @RemoteAction
    public static MergeResponse mergeAFSRecords(String winnerId, String loserId, String fieldChoicesJson) {
        return mergeAFSRecordsInternal(winnerId, loserId, fieldChoicesJson);
    }
    
    
    @RemoteAction
    public static Map<String, Object> getAFSMergeData(String afsId1, String afsId2) {
        return getAFSMergeDataInternal(afsId1, afsId2);
    }
    
    @RemoteAction
    public static List<Map<String, Object>> fieldMeta(String objectName) {
        return getFieldMetadata(objectName);
    }
    
    
    @RemoteAction
    public static SaveRelationshipsResponse saveRelationships(String relationshipsJson) {
        return saveRelationshipsInternal(relationshipsJson);
    }
    
    
    public static MergeResponse mergeAFSRecordsInternal(String winnerId, String loserId, String fieldChoicesJson) {
        MergeResponse response = new MergeResponse();
        Long startTime = System.currentTimeMillis();
        
        try {
            
            if (String.isBlank(winnerId) || String.isBlank(loserId)) {
                throw new MatchstringException('Both winner and loser IDs are required');
            }
            
            if (winnerId.equals(loserId)) {
                throw new MatchstringException('Cannot merge record with itself');
            }
            
            
            List<FieldChoice> fieldChoices = new List<FieldChoice>();
            if (!String.isBlank(fieldChoicesJson)) {
                fieldChoices = (List<FieldChoice>) JSON.deserialize(fieldChoicesJson, List<FieldChoice>.class);
            }
            
            
            Map<String, Object> customerMetadata = getObjectMetadata(CUSTOMER_OBJECT);
            Map<String, Map<String, Object>> fieldMap = (Map<String, Map<String, Object>>) customerMetadata.get('fields');
            
            
            List<String> fieldsToQuery = new List<String>();
            for (String fieldName : fieldMap.keySet()) {
                Map<String, Object> fieldMeta = fieldMap.get(fieldName);
                if ((Boolean) fieldMeta.get('isAccessible')) {
                    fieldsToQuery.add((String) fieldMeta.get('name'));
                }
            }
            
            
            String whereClause = 'Id IN (\'' + winnerId + '\',\'' + loserId + '\')';
            List<Map<String, Object>> recordMaps = queryRecords(CUSTOMER_OBJECT, fieldsToQuery, whereClause);
            
            if (recordMaps.size() != 2) {
                throw new MatchstringException('Could not find both customer records');
            }
            
            Map<String, Object> winner = (String)recordMaps[0].get('Id') == winnerId ? recordMaps[0] : recordMaps[1];
            Map<String, Object> loser = (String)recordMaps[0].get('Id') == loserId ? recordMaps[0] : recordMaps[1];
            
            
            if (fieldChoices.isEmpty()) {
                applyMergeLogic(winner, loser, fieldMap, CUSTOMER_OBJECT);
            } else {
                
                for (FieldChoice choice : fieldChoices) {
                    if (fieldMap.containsKey(choice.fieldName.toLowerCase())) {
                        Map<String, Object> fieldMeta = fieldMap.get(choice.fieldName.toLowerCase());
                        if ((Boolean) fieldMeta.get('isUpdateable')) {
                            
                            
                            String addressRefField = getFieldName('addressReference', CUSTOMER_OBJECT);
                            if (choice.fieldName == addressRefField) {
                                
                                if (choice.value == winnerId || choice.value == loserId) {
                                    continue;
                                }
                            }
                            
                            
                            String fieldType = (String) fieldMeta.get('type');
                            Object convertedValue = convertFieldValue(choice.value, fieldType);
                            winner.put(choice.fieldName, convertedValue);
                        }
                    }
                }
            }
            
            
            
            
            
            
            
            
            String historyId = null;
            
            
            
            
            Integer childrenReparented = reparentCustomerChildren(loserId, winnerId);
            
            
            clearCircularReferences(winner, winnerId, loserId);
            
            
            updateRecord(CUSTOMER_OBJECT, winner);
            
            
            deleteRecord(CUSTOMER_OBJECT, loserId);
            
            
            response.success = true;
            response.message = 'Successfully merged AFS records';
            response.winnerId = winnerId;
            response.loserId = loserId;
            response.mergeHistoryId = historyId;
            response.childrenReparented = childrenReparented;
            response.processingTimeMs = System.currentTimeMillis() - startTime;
            
            
        } catch (Exception e) {
            System.debug(LoggingLevel.ERROR, 'Error merging AFS records: ' + e.getMessage());
            System.debug(LoggingLevel.ERROR, 'Stack trace: ' + e.getStackTraceString());
            
            response.success = false;
            response.message = 'Error merging AFS records: ' + e.getMessage();
            response.processingTimeMs = System.currentTimeMillis() - startTime;
        }
        
        return response;
    }
    
    
    public static Map<String, Object> getAFSMergeDataInternal(String afsId1, String afsId2) {
        Map<String, Object> result = new Map<String, Object>();
        
        try {
            
            Map<String, Object> customerMetadata = getObjectMetadata(CUSTOMER_OBJECT);
            Map<String, Map<String, Object>> fieldMap = (Map<String, Map<String, Object>>) customerMetadata.get('fields');
            
            List<Map<String, Object>> fieldMetadata = new List<Map<String, Object>>();
            List<String> fieldsToQuery = new List<String>();
            
            for (String fieldName : fieldMap.keySet()) {
                Map<String, Object> fieldMeta = fieldMap.get(fieldName);
                String actualFieldName = (String) fieldMeta.get('name');
                if ((Boolean) fieldMeta.get('isAccessible') && actualFieldName != 'Id') {
                    fieldsToQuery.add(actualFieldName);
                    
                    fieldMetadata.add(new Map<String, Object> {
                        'name' => actualFieldName.toLowerCase(), 
                        'apiName' => actualFieldName,            
                        'label' => (String) fieldMeta.get('label'),
                        'type' => (String) fieldMeta.get('type'),
                        'updateable' => (Boolean) fieldMeta.get('isUpdateable'),
                        'calculated' => (Boolean) fieldMeta.get('isCalculated')
                    });
                }
            }
            
            
            fieldsToQuery.add('Id'); 
            String whereClause = 'Id IN (\'' + afsId1 + '\',\'' + afsId2 + '\')';
            List<Map<String, Object>> recordMaps = queryRecords(CUSTOMER_OBJECT, fieldsToQuery, whereClause);
            
            if (recordMaps.size() != 2) {
                throw new MatchstringException('Could not find both customer records. Found: ' + recordMaps.size() + ' records for IDs: ' + afsId1 + ', ' + afsId2);
            }
            
            result.put('success', true);
            result.put('record1', recordMaps[0]);
            result.put('record2', recordMaps[1]);
            result.put('fieldMetadata', fieldMetadata);
            
        } catch (Exception e) {
            result.put('success', false);
            result.put('error', e.getMessage());
        }
        
        return result;
    }
    
    
    public static List<Map<String, Object>> getFieldMetadata(String objectName) {
        List<Map<String, Object>> fieldMetadata = new List<Map<String, Object>>();
        
        try {
            
            Map<String, Object> objectMeta = getObjectMetadata(objectName);
            Map<String, Map<String, Object>> fieldMap = (Map<String, Map<String, Object>>) objectMeta.get('fields');
            
            for (String fieldName : fieldMap.keySet()) {
                Map<String, Object> fieldMeta = fieldMap.get(fieldName);
                if ((Boolean) fieldMeta.get('isAccessible')) {
                    fieldMetadata.add(new Map<String, Object> {
                        'name' => (String) fieldMeta.get('name'),
                        'label' => (String) fieldMeta.get('label'),
                        'type' => (String) fieldMeta.get('type'),
                        'updateable' => (Boolean) fieldMeta.get('isUpdateable'),
                        'calculated' => (Boolean) fieldMeta.get('isCalculated')
                    });
                }
            }
        } catch (Exception e) {
            
        }
        
        return fieldMetadata;
    }
    
    
    private static Object convertFieldValue(String stringValue, String fieldType) {
        try {
            switch on fieldType.toUpperCase() {
                when 'BOOLEAN' {
                    if (String.isBlank(stringValue)) {
                        return false;
                    }
                    return Boolean.valueOf(stringValue);
                }
                when 'INTEGER' {
                    if (String.isBlank(stringValue)) {
                        return null;
                    }
                    return Integer.valueOf(stringValue);
                }
                when 'DOUBLE', 'CURRENCY', 'PERCENT' {
                    if (String.isBlank(stringValue)) {
                        return null;
                    }
                    return Decimal.valueOf(stringValue);
                }
                when 'DATE' {
                    if (String.isBlank(stringValue)) {
                        return null;
                    }
                    return Date.valueOf(stringValue);
                }
                when 'DATETIME' {
                    if (String.isBlank(stringValue)) {
                        return null;
                    }
                    return Datetime.valueOf(stringValue);
                }
                when else {
                    if (String.isBlank(stringValue)) {
                        return null;
                    }
                    return stringValue;
                }
            }
        } catch (Exception e) {
            
            return null;
        }
    }
    
    
    private static void applyMergeLogic(Map<String, Object> winner, Map<String, Object> loser, Map<String, Map<String, Object>> fieldMap, String objectType) {
        
        for (String logicalField : MERGE_RULES.keySet()) {
            String actualFieldName = getFieldName(logicalField, objectType);
            
            if (actualFieldName != null && fieldMap.containsKey(actualFieldName.toLowerCase())) {
                Map<String, Object> fieldMeta = fieldMap.get(actualFieldName.toLowerCase());
                if ((Boolean) fieldMeta.get('isUpdateable')) {
                    Object winnerValue = winner.get(actualFieldName);
                    Object loserValue = loser.get(actualFieldName);
                    String mergeRule = getMergeRule(logicalField);
                    Object mergedValue = applyMergeRule(mergeRule, winnerValue, loserValue);
                    
                    if (mergedValue != null) {
                        winner.put(actualFieldName, mergedValue);
                    }
                }
            }
        }
    }
    
    
    @TestVisible private static Object applyMergeRule(String rule, Object winnerValue, Object loserValue) {
        if (String.isBlank(rule)) {
            rule = 'DEFAULT';
        }
        
        String winnerStr = winnerValue != null ? String.valueOf(winnerValue) : '';
        String loserStr = loserValue != null ? String.valueOf(loserValue) : '';
        
        if (rule.startsWith('LIST:')) {
            
            String priorityList = rule.substring(5); 
            List<String> priorities = priorityList.split(',');
            
            for (String priority : priorities) {
                String trimmedPriority = priority.trim();
                if (winnerStr.equalsIgnoreCase(trimmedPriority)) {
                    return winnerValue;
                }
                if (loserStr.equalsIgnoreCase(trimmedPriority)) {
                    return loserValue;
                }
            }
            
            return winnerValue;
            
        } else if (rule == 'MERGETEXT') {
            
            if (String.isBlank(winnerStr) && String.isBlank(loserStr)) {
                return null;
            }
            if (String.isBlank(winnerStr)) {
                return loserValue;
            }
            if (String.isBlank(loserStr)) {
                return winnerValue;
            }
            return winnerStr + ' ' + loserStr;
            
        } else if (rule == 'SUM') {
            
            try {
                Decimal winnerNum = winnerValue != null ? Decimal.valueOf(String.valueOf(winnerValue)) : 0;
                Decimal loserNum = loserValue != null ? Decimal.valueOf(String.valueOf(loserValue)) : 0;
                return winnerNum + loserNum;
            } catch (Exception e) {
                
                return applyDefaultMergeRule(winnerValue, loserValue);
            }
            
        } else {
            
            return applyDefaultMergeRule(winnerValue, loserValue);
        }
    }
    
    
    @TestVisible private static Object applyDefaultMergeRule(Object winnerValue, Object loserValue) {
        
        if (winnerValue == null && loserValue != null) {
            return loserValue;
        }
        if (loserValue == null && winnerValue != null) {
            return winnerValue;
        }
        
        
        if (winnerValue instanceof Boolean && loserValue instanceof Boolean) {
            Boolean winnerBool = (Boolean) winnerValue;
            Boolean loserBool = (Boolean) loserValue;
            if (!winnerBool && loserBool) {
                return loserValue;
            }
        }
        
        
        return winnerValue;
    }
    
    
    private static Integer reparentCustomerChildren(String loserId, String winnerId) {
        Integer totalReparented = 0;
        
        
        
        
        
        
        if (isRecordOfType(loserId, CUSTOMER_OBJECT) && isRecordOfType(winnerId, CUSTOMER_OBJECT)) {
            return 0;
        }
        
        try {
            
            if (isRecordOfType(loserId, ADDRESS_OBJECT)) {
                String addressRefField = getFieldName('addressReference', CUSTOMER_OBJECT);
                String whereClause = addressRefField + ' = \'' + loserId + '\'';
                
                List<Map<String, Object>> childRecords = queryRecords(
                    CUSTOMER_OBJECT, 
                    new List<String>{'Id'}, 
                    whereClause
                );
                
                if (!childRecords.isEmpty()) {
                    for (Map<String, Object> child : childRecords) {
                        child.put(addressRefField, winnerId); 
                        updateRecord(CUSTOMER_OBJECT, child);
                        totalReparented++;
                    }
                }
            }
            
            
            
        } catch (Exception e) {
            
        }
        
        return totalReparented;
    }
    
    
    private static void clearCircularReferences(Map<String, Object> record, String recordId, String otherRecordId) {
        
        String[] selfRefFields = new String[]{
            getFieldName('addressReference', CUSTOMER_OBJECT),
            'Parent_Customer__c', 
            'Related_Customer__c' 
        };
        
        for (String fieldName : selfRefFields) {
            if (fieldName != null) {
                try {
                    Object fieldValue = record.get(fieldName);
                    if (fieldValue != null) {
                        String fieldValueStr = String.valueOf(fieldValue);
                        
                        
                        if (fieldValueStr == recordId || fieldValueStr == otherRecordId) {
                            record.put(fieldName, null);
                        }
                    }
                } catch (Exception e) {
                    
                }
            }
        }
    }
    
    
    public static SaveRelationshipsResponse saveRelationshipsInternal(String relationshipsJson) {
        SaveRelationshipsResponse response = new SaveRelationshipsResponse();
        Long startTime = System.currentTimeMillis();
        
        try {
            
            if (String.isBlank(relationshipsJson)) {
                throw new MatchstringException('No relationships provided');
            }
            
            
            Map<String, String> relationships = (Map<String, String>) JSON.deserialize(
                relationshipsJson, 
                Map<String, String>.class
            );
            
            if (relationships.isEmpty()) {
                throw new MatchstringException('No relationships to save');
            }
            
            
            
            List<Map<String, Object>> customerUpdates = new List<Map<String, Object>>();
            List<Map<String, Object>> addressUpdates = new List<Map<String, Object>>();
            List<Map<String, Object>> pinpointUpdates = new List<Map<String, Object>>();
            
            for (String childId : relationships.keySet()) {
                String parentId = relationships.get(childId);
                
                if (String.isBlank(childId) || String.isBlank(parentId)) {
                    continue; 
                }
                
                
                if (isRecordOfType(childId, CUSTOMER_OBJECT)) {
                    Map<String, Object> customerUpdate = new Map<String, Object>{'Id' => childId};
                    
                    if (isRecordOfType(parentId, CUSTOMER_OBJECT)) {
                        
                        
                    } else if (isRecordOfType(parentId, ADDRESS_OBJECT)) {
                        
                        String addressRefField = getFieldName('addressReference', CUSTOMER_OBJECT);
                        customerUpdate.put(addressRefField, parentId);
                        customerUpdates.add(customerUpdate);
                    }
                } else if (isRecordOfType(childId, ADDRESS_OBJECT)) {
                    
                    if (isRecordOfType(parentId, ADDRESS_OBJECT)) {
                        Map<String, Object> addressUpdate = new Map<String, Object>{
                            'Id' => childId,
                            'PAF_Record__c' => parentId 
                        };
                        addressUpdates.add(addressUpdate);
                    }
                } else if (isRecordOfType(childId, PINPOINT_OBJECT)) {
                    
                    if (isRecordOfType(parentId, ADDRESS_OBJECT)) {
                        String addressRefField = getFieldName('addressReference', PINPOINT_OBJECT);
                        Map<String, Object> pinpointUpdate = new Map<String, Object>{
                            'Id' => childId
                        };
                        pinpointUpdate.put(addressRefField, parentId);
                        pinpointUpdates.add(pinpointUpdate);
                    }
                }
            }
            
            
            
            Integer chunksProcessed = 0;
            
            if (!customerUpdates.isEmpty()) {
                chunksProcessed += executeChunkedDML(customerUpdates, CUSTOMER_OBJECT);
            }
            
            if (!addressUpdates.isEmpty()) {
                chunksProcessed += executeChunkedDML(addressUpdates, ADDRESS_OBJECT);
            }
            
            if (!pinpointUpdates.isEmpty()) {
                chunksProcessed += executeChunkedDML(pinpointUpdates, PINPOINT_OBJECT);
            }
            
            
            Long endTime = System.currentTimeMillis();
            response.success = true;
            response.message = 'Successfully saved ' + relationships.size() + ' relationships';
            response.totalRelationships = relationships.size();
            response.afsUpdated = customerUpdates.size();
            response.pafUpdated = addressUpdates.size();
            response.pinpointUpdated = pinpointUpdates.size();
            response.chunksProcessed = chunksProcessed;
            response.processingTimeMs = endTime - startTime;
            
            
        } catch (Exception e) {
            System.debug(LoggingLevel.ERROR, 'Error saving relationships: ' + e.getMessage());
            System.debug(LoggingLevel.ERROR, 'Stack trace: ' + e.getStackTraceString());
            
            response.success = false;
            response.message = 'Error saving relationships: ' + e.getMessage();
            response.processingTimeMs = System.currentTimeMillis() - startTime;
        }
        
        return response;
    }
    
    
    private static Integer executeChunkedDML(List<Map<String, Object>> records, String objectType) {
        Integer chunkSize = DML_CHUNK_SIZE;
        Integer chunksProcessed = 0;
        
        for (Integer i = 0; i < records.size(); i += chunkSize) {
            Integer endIndex = Math.min(i + chunkSize, records.size());
            List<Map<String, Object>> chunk = new List<Map<String, Object>>();
            
            
            for (Integer j = i; j < endIndex; j++) {
                chunk.add(records[j]);
            }
            
            try {
                
                for (Map<String, Object> record : chunk) {
                    updateRecord(objectType, record);
                }
                
                chunksProcessed++;
                
            } catch (Exception e) {
                System.debug(LoggingLevel.ERROR, 'Save Exception in chunk ' + (chunksProcessed + 1) + ': ' + e.getMessage());
                throw new MatchstringException('Failed to update ' + objectType + ' records: ' + e.getMessage());
            }
        }
        
        return chunksProcessed;
    }
    
    
    private static Boolean isCustomerId(String recordId) {
        return isRecordOfType(recordId, CUSTOMER_OBJECT);
    }
    
    
    private static Boolean isAddressId(String recordId) {
        return isRecordOfType(recordId, ADDRESS_OBJECT);
    }
    
    
    private static Boolean isPinpointId(String recordId) {
        return isRecordOfType(recordId, PINPOINT_OBJECT);
    }
     
}

