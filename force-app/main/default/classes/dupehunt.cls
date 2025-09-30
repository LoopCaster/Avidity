global without sharing class dupehunt{
	/**
	 * Returns the count of records for a specified object with optional filtering.
	 * @param t The API name of the object (e.g., 'Account', 'PAF__c') [aka table]
	 * @return The count of records.
	 */
	@RemoteAction @ReadOnly public static Integer c(string t){
		if(!Schema.getGlobalDescribe().containsKey(t))throw new IllegalArgumentException('Bad obj');// Validate object
		return(Integer)Database.countQuery('SELECT COUNT()FROM '+t);
	}

	/**
	 * Returns (with offset / limit) a specific object; specific fields are given
	 * @param t The API name of the object (e.g., 'Account', 'PAF__c') [aka table]
	 * @param o offset
	 * @param l limit (max 100,000)
	 * @param f list of fields
	 * @return The records
	 */
	@RemoteAction @ReadOnly public static List<sObject>r(String t,List<string>f,Integer o,Integer l){
		Map<String,Schema.SObjectType>g=Schema.getGlobalDescribe();
		if(!g.containsKey(t))throw new IllegalArgumentException('Bad obj');// validate object
		Map<String,Schema.SObjectField>m=g.get(t).getDescribe().fields.getMap();// get fieldmap (m = fieldmap)
		Set<String>v=new Set<String>();for(String z:f)if(m.containsKey(z))v.add(z);// validate fields (v = validFields)
		v.add('Id');// at minimum we are returning Id, even if not specified
		return Database.query('SELECT '+String.join(v,', ')+' FROM '+t+' ORDER BY Id DESC LIMIT:l OFFSET:o');// Build and return dynamic SOQL
	}

	/**
	 * Returns describe.
	 * @return Describe
	 */
	@RemoteAction @ReadOnly public static Map<String,Schema.SObjectType>d(){
		return Schema.getGlobalDescribe();
	}

	/**
	 * Returns fieldmap
	 * @param t The API name of the object (e.g., 'Account', 'PAF__c') [aka table]
	 * @return fieldmap for specified object
	 */
	@RemoteAction @ReadOnly public static Map<String,Schema.SObjectField>m(string t){
		Map<String,Schema.SObjectType>g=Schema.getGlobalDescribe();
		if(!g.containsKey(t))throw new IllegalArgumentException('Bad obj');// validate object
		return g.get(t).getDescribe().fields.getMap();// return fieldmap
	} 
}