// Delete Pinpoint records in batches of 10,000 (Apex DML limit)
// Run this multiple times until no more records are found

List<Pinpoint__c> recordsToDelete = [
    SELECT Id 
    FROM Pinpoint__c 
    LIMIT 10000
];

if (recordsToDelete.size() > 0) {
    System.debug('Deleting ' + recordsToDelete.size() + ' Pinpoint records...');
    
    try {
        delete recordsToDelete;
        System.debug('Successfully deleted ' + recordsToDelete.size() + ' records');
        System.debug('Records remaining: Run this script again to delete more');
    } catch (Exception e) {
        System.debug('Error deleting records: ' + e.getMessage());
    }
} else {
    System.debug('No Pinpoint records found to delete');
}
