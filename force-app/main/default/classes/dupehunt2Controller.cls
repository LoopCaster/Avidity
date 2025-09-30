public with sharing class dupehunt2Controller {
    
    // Configuration constants - easy to change for different platforms
    private static final String CUSTOMER_OBJECT = 'AFS__c';
    private static final String ADDRESS_OBJECT = 'PAF__c';
    private static final String MERGE_HISTORY_OBJECT = 'AFS_Merge_History__c';
    
    // Field mappings for easier portability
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
    
    // Merge logic rules - configurable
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
    
    // System fields to exclude from merges
    private static final Set<String> SYSTEM_FIELDS = new Set<String>{
        'Id', 'CreatedDate', 'CreatedById', 'LastModifiedDate', 
        'LastModifiedById', 'SystemModstamp', 'OwnerId', 'IsDeleted',
        'LastActivityDate', 'LastReferencedDate', 'LastViewedDate', 'CurrencyIsoCode'
    };
    
    private static final Integer DML_CHUNK_SIZE = 200;
    
    // =============================================================================
    // UTILITY METHODS - Abstraction layer for easier portability
    // =============================================================================
    
    /**
     * Query records from any object - abstracts away Salesforce SOQL
     */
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
                recordMap.put('Id', record.Id); // Always include Id
                result.add(recordMap);
            }
            
            return result;
        } catch (Exception e) {
            throw new MatchstringException('Query failed for ' + objectName + ': ' + e.getMessage());
        }
    }
    
    /**
     * Get object metadata - abstracts away Salesforce Schema operations
     */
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
    
    /**
     * Update a single record - abstracts away Salesforce DML
     */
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
    
    /**
     * Delete a single record - abstracts away Salesforce DML
     */
    private static void deleteRecord(String objectName, String recordId) {
        try {
            SObject sObj = Schema.getGlobalDescribe().get(objectName).newSObject();
            sObj.Id = recordId;
            delete sObj;
        } catch (Exception e) {
            throw new MatchstringException('Failed to delete ' + objectName + ' record: ' + e.getMessage());
        }
    }
    
    /**
     * Check if record ID belongs to specific object type
     */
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
            // Fall through to return false
        }
        
        return false;
    }
    
    /**
     * Get actual field name from logical field name
     */
    private static String getFieldName(String logicalField) {
        return CUSTOMER_FIELDS.get(logicalField);
    }
    
    /**
     * Get merge rule for a logical field
     */
    private static String getMergeRule(String logicalField) {
        return MERGE_RULES.get(logicalField) != null ? MERGE_RULES.get(logicalField) : 'DEFAULT';
    }
    
    /**
     * Check if field should be excluded from merge operations
     */
    private static Boolean isSystemField(String fieldName) {
        return SYSTEM_FIELDS.contains(fieldName);
    }
    
    // Response wrapper for save operations
    public class SaveRelationshipsResponse {
        @AuraEnabled public Boolean success { get; set; }
        @AuraEnabled public String message { get; set; }
        @AuraEnabled public Integer totalRelationships { get; set; }
        @AuraEnabled public Integer afsUpdated { get; set; }
        @AuraEnabled public Integer pafUpdated { get; set; }
        @AuraEnabled public Integer chunksProcessed { get; set; }
        @AuraEnabled public Long processingTimeMs { get; set; }
        
        public SaveRelationshipsResponse() {
            this.success = false;
        }
    }
    
    // Exception wrapper for remote method responses
    public class MatchstringException extends Exception {}
    
    // Response wrapper for merge operations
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
    
    // Wrapper for field merge choices
    public class FieldChoice {
        @AuraEnabled public String fieldName { get; set; }
        @AuraEnabled public String value { get; set; }
        @AuraEnabled public String source { get; set; } // 'winner', 'loser', or 'merged'
    }
    
    /**
     * Merges two AFS records with field-level choices and relationship handling
     * @param winnerId ID of the AFS record to keep
     * @param loserId ID of the AFS record to merge and delete
     * @param fieldChoicesJson JSON string of field choices: [{"fieldName": "CUS_Name3__c", "value": "merged value", "source": "winner"}]
     * @return MergeResponse with operation results
     */
    @RemoteAction
    public static MergeResponse mergeAFSRecords(String winnerId, String loserId, String fieldChoicesJson) {
        return mergeAFSRecordsInternal(winnerId, loserId, fieldChoicesJson);
    }
    
    /**
     * Gets AFS record data for merge comparison UI
     * @param afsId1 First AFS record ID
     * @param afsId2 Second AFS record ID  
     * @return Map containing both records and field metadata
     */
    @RemoteAction
    public static Map<String, Object> getAFSMergeData(String afsId1, String afsId2) {
        return getAFSMergeDataInternal(afsId1, afsId2);
    }
    
    @RemoteAction
    public static List<Map<String, Object>> fieldMeta(String objectName) {
        return getFieldMetadata(objectName);
    }
    
    /**
     * Saves parent-child relationships with proper chunking and error handling
     * @param relationshipsJson JSON string of relationships: {"childId": "parentId", ...}
     * @return SaveRelationshipsResponse with operation results
     */
    @RemoteAction
    public static SaveRelationshipsResponse saveRelationships(String relationshipsJson) {
        return saveRelationshipsInternal(relationshipsJson);
    }
    
    /**
     * Internal method for merging AFS records
     * @param winnerId ID of the AFS record to keep
     * @param loserId ID of the AFS record to merge and delete
     * @param fieldChoicesJson JSON string of field choices
     * @return MergeResponse with operation results
     */
    public static MergeResponse mergeAFSRecordsInternal(String winnerId, String loserId, String fieldChoicesJson) {
        MergeResponse response = new MergeResponse();
        Long startTime = System.currentTimeMillis();
        
        try {
            // Validate inputs
            if (String.isBlank(winnerId) || String.isBlank(loserId)) {
                throw new MatchstringException('Both winner and loser IDs are required');
            }
            
            if (winnerId.equals(loserId)) {
                throw new MatchstringException('Cannot merge record with itself');
            }
            
            // Parse field choices
            List<FieldChoice> fieldChoices = new List<FieldChoice>();
            if (!String.isBlank(fieldChoicesJson)) {
                fieldChoices = (List<FieldChoice>) JSON.deserialize(fieldChoicesJson, List<FieldChoice>.class);
            }
            
            // Get object metadata using utility method
            Map<String, Object> customerMetadata = getObjectMetadata(CUSTOMER_OBJECT);
            Map<String, Map<String, Object>> fieldMap = (Map<String, Map<String, Object>>) customerMetadata.get('fields');
            
            // Build field list for query
            List<String> fieldsToQuery = new List<String>();
            for (String fieldName : fieldMap.keySet()) {
                Map<String, Object> fieldMeta = fieldMap.get(fieldName);
                if ((Boolean) fieldMeta.get('isAccessible')) {
                    fieldsToQuery.add((String) fieldMeta.get('name'));
                }
            }
            
            // Query records using utility method
            String whereClause = 'Id IN (\'' + winnerId + '\',\'' + loserId + '\')';
            List<Map<String, Object>> recordMaps = queryRecords(CUSTOMER_OBJECT, fieldsToQuery, whereClause);
            
            if (recordMaps.size() != 2) {
                throw new MatchstringException('Could not find both customer records');
            }
            
            Map<String, Object> winner = (String)recordMaps[0].get('Id') == winnerId ? recordMaps[0] : recordMaps[1];
            Map<String, Object> loser = (String)recordMaps[0].get('Id') == loserId ? recordMaps[0] : recordMaps[1];
            
            // Apply merge logic if no explicit field choices provided
            if (fieldChoices.isEmpty()) {
                applyMergeLogic(winner, loser, fieldMap);
            } else {
                // Apply user-selected field choices
                for (FieldChoice choice : fieldChoices) {
                    if (fieldMap.containsKey(choice.fieldName.toLowerCase())) {
                        Map<String, Object> fieldMeta = fieldMap.get(choice.fieldName.toLowerCase());
                        if ((Boolean) fieldMeta.get('isUpdateable')) {
                            
                            // Prevent circular dependencies for self-referencing fields
                            String addressRefField = getFieldName('addressReference');
                            if (choice.fieldName == addressRefField) {
                                // Don't allow a record to reference itself or create circular chains
                                if (choice.value == winnerId || choice.value == loserId) {
                                    continue;
                                }
                            }
                            
                            // Convert string value to appropriate type
                            String fieldType = (String) fieldMeta.get('type');
                            Object convertedValue = convertFieldValue(choice.value, fieldType);
                            winner.put(choice.fieldName, convertedValue);
                        }
                    }
                }
            }
            
            // Create merge history record BEFORE deletion
            // TODO: Create AFS_Merge_History__c object with these fields:
            // - Winner__c (Lookup to AFS__c)
            // - Loser_ID__c (Text 18)
            // - Loser_Data__c (Long Text Area)
            // - Merge_Date__c (DateTime) 
            // - Merged_By__c (Lookup to User)
            String historyId = null;
            
            /*
            AFS_Merge_History__c history = new AFS_Merge_History__c(
                Winner__c = winnerId,
                Loser_ID__c = loserId,
                Loser_Data__c = JSON.serialize(loser),
                Merge_Date__c = System.now(),
                Merged_By__c = UserInfo.getUserId()
            );
            insert history;
            historyId = history.Id;
            */
            
            // Reparent child records (any records that reference the loser should reference the winner)
            Integer childrenReparented = reparentCustomerChildren(loserId, winnerId);
            
            // Clear any circular references before update
            clearCircularReferences(winner, winnerId, loserId);
            
            // Update winner with merged field values
            updateRecord(CUSTOMER_OBJECT, winner);
            
            // Delete loser
            deleteRecord(CUSTOMER_OBJECT, loserId);
            
            // Build success response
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
    
    /**
     * Internal method for getting AFS merge data
     */
    public static Map<String, Object> getAFSMergeDataInternal(String afsId1, String afsId2) {
        Map<String, Object> result = new Map<String, Object>();
        
        try {
            // Get field metadata using utility method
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
                        'name' => actualFieldName.toLowerCase(), // convenience for case-insensitive filtering on client
                        'apiName' => actualFieldName,            // exact API name for record value access
                        'label' => (String) fieldMeta.get('label'),
                        'type' => (String) fieldMeta.get('type'),
                        'updateable' => (Boolean) fieldMeta.get('isUpdateable'),
                        'calculated' => (Boolean) fieldMeta.get('isCalculated')
                    });
                }
            }
            
            // Query the records using utility method
            fieldsToQuery.add('Id'); // Always include Id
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
    
    /**
     * Gets field metadata for a given object
     * @param objectName The API name of the object
     * @return List of field metadata maps
     */
    public static List<Map<String, Object>> getFieldMetadata(String objectName) {
        List<Map<String, Object>> fieldMetadata = new List<Map<String, Object>>();
        
        try {
            // Get metadata using utility method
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
            // Ignore field metadata errors
        }
        
        return fieldMetadata;
    }
    
    /**
     * Converts string value to appropriate field type
     * @param stringValue The string value from UI
     * @param fieldType The field type name
     * @return Converted value of appropriate type
     */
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
            // Return null if conversion fails
            return null;
        }
    }
    
    /**
     * Applies merge logic rules to winner record
     * @param winner The record to keep (will be updated)
     * @param loser The record being merged in (will be deleted)
     * @param fieldMap Map of field metadata
     */
    private static void applyMergeLogic(Map<String, Object> winner, Map<String, Object> loser, Map<String, Map<String, Object>> fieldMap) {
        // Apply merge logic to each configured field using logical field names
        for (String logicalField : MERGE_RULES.keySet()) {
            String actualFieldName = getFieldName(logicalField);
            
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
    
    /**
     * Applies a specific merge rule to two field values
     * @param rule The merge rule (DEFAULT, MERGETEXT, LIST:values, etc.)
     * @param winnerValue The value from the winner record
     * @param loserValue The value from the loser record  
     * @return The merged value
     */
    private static Object applyMergeRule(String rule, Object winnerValue, Object loserValue) {
        if (String.isBlank(rule)) {
            rule = 'DEFAULT';
        }
        
        String winnerStr = winnerValue != null ? String.valueOf(winnerValue) : '';
        String loserStr = loserValue != null ? String.valueOf(loserValue) : '';
        
        if (rule.startsWith('LIST:')) {
            // List-based priority merge
            String priorityList = rule.substring(5); // Remove 'LIST:' prefix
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
            // If neither matches priority list, keep winner
            return winnerValue;
            
        } else if (rule == 'MERGETEXT') {
            // Combine text fields with space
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
            // Add numeric values
            try {
                Decimal winnerNum = winnerValue != null ? Decimal.valueOf(String.valueOf(winnerValue)) : 0;
                Decimal loserNum = loserValue != null ? Decimal.valueOf(String.valueOf(loserValue)) : 0;
                return winnerNum + loserNum;
            } catch (Exception e) {
                // If not numeric, fall back to DEFAULT
                return applyDefaultMergeRule(winnerValue, loserValue);
            }
            
        } else {
            // DEFAULT merge logic
            return applyDefaultMergeRule(winnerValue, loserValue);
        }
    }
    
    /**
     * Applies default merge logic (keep non-empty, prefer winner)
     */
    private static Object applyDefaultMergeRule(Object winnerValue, Object loserValue) {
        // Keep non-empty over empty
        if (winnerValue == null && loserValue != null) {
            return loserValue;
        }
        if (loserValue == null && winnerValue != null) {
            return winnerValue;
        }
        
        // Handle boolean preference (true over false)
        if (winnerValue instanceof Boolean && loserValue instanceof Boolean) {
            Boolean winnerBool = (Boolean) winnerValue;
            Boolean loserBool = (Boolean) loserValue;
            if (!winnerBool && loserBool) {
                return loserValue;
            }
        }
        
        // Default: keep winner's value
        return winnerValue;
    }
    
    /**
     * Reparents child records from loser to winner
     */
    private static Integer reparentCustomerChildren(String loserId, String winnerId) {
        Integer totalReparented = 0;
        
        // Note: This would need to be customized based on actual child relationships
        // Skip reparenting for customer-to-customer merges since address references should only point to address records
        
        // Only reparent if we're moving from a customer to an address or address to address
        // For customer to customer merges, we don't reparent since it would create invalid references
        if (isRecordOfType(loserId, CUSTOMER_OBJECT) && isRecordOfType(winnerId, CUSTOMER_OBJECT)) {
            return 0;
        }
        
        try {
            // Handle address reference relationships if the loser was an address record
            if (isRecordOfType(loserId, ADDRESS_OBJECT)) {
                String addressRefField = getFieldName('addressReference');
                String whereClause = addressRefField + ' = \'' + loserId + '\'';
                
                List<Map<String, Object>> childRecords = queryRecords(
                    CUSTOMER_OBJECT, 
                    new List<String>{'Id'}, 
                    whereClause
                );
                
                if (!childRecords.isEmpty()) {
                    for (Map<String, Object> child : childRecords) {
                        child.put(addressRefField, winnerId); // Only valid if winnerId is also an address
                        updateRecord(CUSTOMER_OBJECT, child);
                        totalReparented++;
                    }
                }
            }
            
            // TODO: Add handling for other custom objects that might reference customer records
            
        } catch (Exception e) {
            // Log error but don't fail the merge
        }
        
        return totalReparented;
    }
    
    /**
     * Clears any circular references that could cause hierarchy constraint violations
     * @param record The record to clear references on
     * @param recordId The ID of the record being updated
     * @param otherRecordId The ID of the other record in the merge
     */
    private static void clearCircularReferences(Map<String, Object> record, String recordId, String otherRecordId) {
        // Check for common self-referencing fields that could cause circular dependencies
        String[] selfRefFields = new String[]{
            getFieldName('addressReference'),
            'Parent_Customer__c', // Example parent relationship
            'Related_Customer__c' // Example related relationship
        };
        
        for (String fieldName : selfRefFields) {
            if (fieldName != null) {
                try {
                    Object fieldValue = record.get(fieldName);
                    if (fieldValue != null) {
                        String fieldValueStr = String.valueOf(fieldValue);
                        
                        // Clear the field if it points to itself or the other record in the merge
                        if (fieldValueStr == recordId || fieldValueStr == otherRecordId) {
                            record.put(fieldName, null);
                        }
                    }
                } catch (Exception e) {
                    // Field might not exist, ignore
                }
            }
        }
    }
    
    /**
     * Internal method for saving relationships - can be called from tests
     * @param relationshipsJson JSON string of relationships: {"childId": "parentId", ...}
     * @return SaveRelationshipsResponse with operation results
     */
    public static SaveRelationshipsResponse saveRelationshipsInternal(String relationshipsJson) {
        SaveRelationshipsResponse response = new SaveRelationshipsResponse();
        Long startTime = System.currentTimeMillis();
        
        try {
            // Validate input
            if (String.isBlank(relationshipsJson)) {
                throw new MatchstringException('No relationships provided');
            }
            
            // Parse relationships
            Map<String, String> relationships = (Map<String, String>) JSON.deserialize(
                relationshipsJson, 
                Map<String, String>.class
            );
            
            if (relationships.isEmpty()) {
                throw new MatchstringException('No relationships to save');
            }
            
            
            // Separate customer and address updates
            List<Map<String, Object>> customerUpdates = new List<Map<String, Object>>();
            List<Map<String, Object>> addressUpdates = new List<Map<String, Object>>();
            
            for (String childId : relationships.keySet()) {
                String parentId = relationships.get(childId);
                
                if (String.isBlank(childId) || String.isBlank(parentId)) {
                    continue; // Skip invalid entries
                }
                
                // Determine record types using utility method
                if (isRecordOfType(childId, CUSTOMER_OBJECT)) {
                    Map<String, Object> customerUpdate = new Map<String, Object>{'Id' => childId};
                    
                    if (isRecordOfType(parentId, CUSTOMER_OBJECT)) {
                        // Customer to customer relationship (if field exists)
                        // customerUpdate.put('Parent_Customer__c', parentId);
                    } else if (isRecordOfType(parentId, ADDRESS_OBJECT)) {
                        // Customer to address relationship
                        String addressRefField = getFieldName('addressReference');
                        customerUpdate.put(addressRefField, parentId);
                        customerUpdates.add(customerUpdate);
                    }
                } else if (isRecordOfType(childId, ADDRESS_OBJECT)) {
                    // Address to address relationship
                    if (isRecordOfType(parentId, ADDRESS_OBJECT)) {
                        Map<String, Object> addressUpdate = new Map<String, Object>{
                            'Id' => childId,
                            'PAF_Record__c' => parentId // This would need to be configurable too
                        };
                        addressUpdates.add(addressUpdate);
                    }
                }
            }
            
            
            // Execute chunked operations
            Integer chunksProcessed = 0;
            
            if (!customerUpdates.isEmpty()) {
                chunksProcessed += executeChunkedDML(customerUpdates, CUSTOMER_OBJECT);
            }
            
            if (!addressUpdates.isEmpty()) {
                chunksProcessed += executeChunkedDML(addressUpdates, ADDRESS_OBJECT);
            }
            
            // Build success response
            Long endTime = System.currentTimeMillis();
            response.success = true;
            response.message = 'Successfully saved ' + relationships.size() + ' relationships';
            response.totalRelationships = relationships.size();
            response.afsUpdated = customerUpdates.size();
            response.pafUpdated = addressUpdates.size();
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
    
    /**
     * Executes operations in chunks to avoid limits
     * @param records List of record maps to update
     * @param objectType String name of the object type for logging
     * @return Integer number of chunks processed
     */
    private static Integer executeChunkedDML(List<Map<String, Object>> records, String objectType) {
        Integer chunkSize = DML_CHUNK_SIZE;
        Integer chunksProcessed = 0;
        
        for (Integer i = 0; i < records.size(); i += chunkSize) {
            Integer endIndex = Math.min(i + chunkSize, records.size());
            List<Map<String, Object>> chunk = new List<Map<String, Object>>();
            
            // Build chunk
            for (Integer j = i; j < endIndex; j++) {
                chunk.add(records[j]);
            }
            
            try {
                // Update each record in the chunk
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
    
    /**
     * Utility method to check if an ID belongs to customer object
     */
    private static Boolean isCustomerId(String recordId) {
        return isRecordOfType(recordId, CUSTOMER_OBJECT);
    }
    
    /**
     * Utility method to check if an ID belongs to address object
     */
    private static Boolean isAddressId(String recordId) {
        return isRecordOfType(recordId, ADDRESS_OBJECT);
    }
     
}