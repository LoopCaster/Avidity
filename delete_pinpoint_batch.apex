// Batch class to delete ALL Pinpoint records automatically
// Execute once: Database.executeBatch(new DeletePinpointBatch(), 10000);

public class DeletePinpointBatch implements Database.Batchable<sObject> {
    
    public Database.QueryLocator start(Database.BatchableContext bc) {
        return Database.getQueryLocator('SELECT Id FROM Pinpoint__c');
    }
    
    public void execute(Database.BatchableContext bc, List<Pinpoint__c> records) {
        try {
            delete records;
            System.debug('Deleted ' + records.size() + ' Pinpoint records');
        } catch (Exception e) {
            System.debug('Error deleting batch: ' + e.getMessage());
        }
    }
    
    public void finish(Database.BatchableContext bc) {
        System.debug('Pinpoint record deletion batch completed');
    }
}

// To execute this batch class, run:
// Database.executeBatch(new DeletePinpointBatch(), 10000);
