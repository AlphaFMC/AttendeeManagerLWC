public with sharing class attendeeManagerLWCController {
    @AuraEnabled(cacheable=true)
    public static List<SObject> getRelatedRecords(String recordId, List<String> fieldsToQuery, String objectToQuery, String relatedField, List<Object> filters, List<Object> notEqFilters, List<Object> likeFilters, String sortedBy, String sortDirection, Integer limitTo, Integer offset, String lastRecordId) {
        System.debug('In getRelatedRecords');
        if(!(recordId instanceof Id)) {
            throw new attendeeManagerLWCControllerException('Invalid record Id');
        }
        if(String.isBlank(objectToQuery)) {
            throw new attendeeManagerLWCControllerException('attendeeManagerLWCController.getRelatedRecords error: objectToQuery cannot be blank');
        }
        if(String.isBlank(relatedField)) {
            throw new attendeeManagerLWCControllerException('attendeeManagerLWCController.getRelatedRecords error: relatedField cannot be blank');
        }

        List<SObject> results = new List<SObject>();

        //Combine field labels into string seperated by comma
        String fields = '';
        if(!fieldsToQuery.isEmpty()) {
            fields += String.join(fieldsToQuery, ', ');
        }

        //Sanitize user input
        recordId = String.escapeSingleQuotes(recordId);
        fields = String.escapeSingleQuotes(fields);
        objectToQuery = String.escapeSingleQuotes(objectToQuery);
        relatedField = String.escapeSingleQuotes(relatedField);

        String query = 'SELECT Id';

        if(!String.isBlank(fields))
            query += ', ' + fields;

        query += ' FROM ' + objectToQuery;
        query += ' WHERE ' + relatedField + ' = ';
        query += '\'' + recordId + '\'';

        System.debug('filters: ' + JSON.serialize(filters));
        System.debug('notEqFilters: ' + JSON.serialize(notEqFilters));
        System.debug('likefilter: ' + JSON.serialize(likeFilters));

        //Add filters to query
        if(!filters.isEmpty()) 
            query += getFilterString('equals', filters);
            
        if(!notEqFilters.isEmpty()) 
            query += getFilterString('notequals', notEqFilters);

        if(!likeFilters.isEmpty())
            query += getFilterString('LIKE', likeFilters);

        if(!String.isBlank(lastRecordId))
            query += 'AND Id > :lastRecordId ORDER BY Id';

        if(!String.isBlank(sortedBy)) {
            query += ' ORDER BY '+ sortedBy;
            if(sortDirection == 'asc') {
                query += ' ASC';
            }
            if(sortDirection == 'desc') {
                query += ' DESC';
            }
        }

        // if(!sortedBy.isEmpty()) {
        //     query += ' ORDER BY '+ sortedBy[0];
        //     if(sortDirection == 'asc') {
        //         query += ' ASC';
        //     }
        //     if(sortDirection == 'desc') {
        //         query += ' DESC';
        //     }
        // }

        //Add limit if value is greater than 0
        // if (limitTo != null && limitTo > 0) 
        //     query += ' LIMIT ' + limitTo;

        // if (offset != null)
        //     query += ' OFFSET ' + offset;
        //:::Add security enforced

        try {
            System.debug('attendeeManagerLWCController.getRelatedRecords query: ' + query);
            results = Database.query(query);
        } catch (Exception e) {
            System.debug('attendeeManagerLWCController.getRelatedRecords query failed: ' + e);
            throw new attendeeManagerLWCControllerException('attendeeManagerLWCController.getRelatedRecords error: ' + e);
        }

        return results;
    }

    @AuraEnabled(cacheable=true)
    public static List<SObject> getPicklistValues (String objectToQuery, String apiNames) {
        List<PicklistValueInfo> results;
        if(String.isBlank(apiNames)) return results;

        List<String> apiNamesArray = apiNames.split(';', -1);

        String query = 'SELECT Label, Value, EntityParticle.QualifiedApiName FROM PicklistValueInfo WHERE EntityParticle.EntityDefinition.QualifiedApiName=';
        query += '\'' + objectToQuery + '\' AND (';
        for(String apiName: apiNamesArray) {
            query += 'EntityParticle.QualifiedApiName = \'' + apiName + '\' OR ';
        }
        query = query.substringBeforeLast(' OR ');
        query += ') and isActive = true';

        System.debug(':::'+query);
        results = Database.query(query);
        return results;
    }

    @AuraEnabled
    public static void updateRecords (List<Id> ids, List<String> fieldUpdates) {
        Map<String, String> updateMap = new Map<String, String>();
        List<SObject> updatedRecords = new List<SObject>();

        for(String fieldUpdate: fieldUpdates) {
            String field = fieldUpdate.substringBeforeLast(':');
            String value = fieldUpdate.substringAfterLast(':');
            updateMap.put(field, value);
        }

        System.debug('updating records: Status -> '+updateMap.get('Status'));

        for(Id id: ids) {
            SObject updatedRecord = id.getSObjectType().newSObject(id);
            for(String field: updateMap.keySet()) {
                updatedRecord.put(field, updateMap.get(field));
            }
            updatedRecords.add(updatedRecord);
        }
        System.debug('Updated records -> '+ updatedRecords);

        try {
            update updatedRecords;
            System.debug('attendeeManagerLWCController: updateRecords success');
        } catch (Exception e) {
            throw new attendeeManagerLWCControllerException('attendeeManagerLWCController: updateRecords exception: '+e);
        }
    }

    @AuraEnabled
    public static void deleteRecords(List<Id> recordIds) {
        //Delete records based on record Id & get results
        Database.DeleteResult[] deleteResults = Database.delete(recordIds);
        List<Database.Error> errs = new List<Database.Error>();
        Integer successAmount = 0;
        //Gather successes count and errors
        for(Database.DeleteResult result: deleteResults) {
            if(result.isSuccess()) {
                successAmount += 1;
            } 
            else {
                errs.addAll(result.getErrors());
            }
        }
        //If there are errors log them and throw exception
        if(!errs.isEmpty()) {
            System.debug(successAmount + ' record(s) deleted successfully');
            System.debug('Failures:');
            for(Database.Error err: errs) {
                System.debug(err.getStatusCode() + ': ' + err.getMessage());
            }
            throw new attendeeManagerLWCControllerException('attendeeManagerLWCController: deleteRecords exception');
        }
        else {
            System.debug(successAmount + ' record(s) deleted successfully');
        }
    }

    @AuraEnabled
    public static String getUserPublicGroups(){
        String groupString = '';
        Id userId = UserInfo.getUserId();

        List<GroupMember> groupList = [
            SELECT Group.Name 
            FROM GroupMember 
            WHERE UserOrGroupId =: userId
        ];

        if(groupList.isEmpty()) {
            return groupString;
        }

        for(GroupMember groupItem: groupList) {
            groupString += groupItem.Group.Name + ',';
        }
        groupString = groupString.removeEnd(',');

        System.debug('Triggering users public groups: ' + groupString);
        return groupString;
    }

    private static String getFilterString(String option, List<Object> filters) {
        String filterString = ' AND (';

        switch on option {
            when 'equals' {
                for(Object filter: filters) {
                    String serializedFilter = JSON.serialize(filter);
                    System.debug('Filter string: '+serializedFilter);
                    String field = serializedFilter.substringBeforeLast(':').substringBetween('\"');
                    String values = serializedFilter.substringAfterLast(':').substringBetween('\"');

                    //Sanitize inputs
                    field = String.escapeSingleQuotes(field);
                    values = String.escapeSingleQuotes(values);
                    
                    for(String value: values.split(',')) {
                        System.debug('getFilterString loop: '+value);
                        filterString += generateFilterSegment(field, value.trim(), '=') + ' ';
                    }
                    filterString = filterString.removeEnd(' OR ');
                    filterString += ') AND (';
                }
            }
            when 'notequals' {
                for(Object filter: filters) {
                    String serializedFilter = JSON.serialize(filter);
                    String field = serializedFilter.substringBeforeLast(':').substringBetween('\"');
                    String values = serializedFilter.substringAfterLast(':').substringBetween('\"');

                    //Sanitize inputs
                    field = String.escapeSingleQuotes(field);
                    values = String.escapeSingleQuotes(values);
                    
                    for(String value: values.split(',')) {
                        System.debug('getFilterString loop: '+value);
                        filterString += generateFilterSegment(field, value.trim(), '!=') + ' ';
                    }
                }
            }
            when 'LIKE' {
                for(Object filter: filters) {
                    String serializedFilter = JSON.serialize(filter);
                    String field = serializedFilter?.substringBeforeLast(':')?.substringBetween('\"');
                    String values = serializedFilter?.substringAfterLast(':')?.substringBetween('\"');

                    //Sanitize inputs
                    field = String.escapeSingleQuotes(field);
                    values = String.escapeSingleQuotes(values);
                    
                    for(String value: values.split(',')) {
                        System.debug('getFilterString loop: '+value);
                        filterString += generateLikeFilterSegment(field, value.trim()) + ' ';
                    }
                }
                filterString = filterString.removeEnd(' AND ');
                filterString += ')';
            }
            when else {
                System.debug('Error in attendeeManagerLWCController.getFilterString: Invalid operator');
            }
        }

        //Remove the trailing "AND" or "OR" if they exist
        filterString = filterString.removeEnd(' AND (');
        filterString = filterString.removeEnd(' OR ');
        //filterString += ')';

        return filterString;
    }

    @AuraEnabled
    public static List<AsyncApexJob> getBatchStatusInfo(String batchId) {
        System.debug('Querying for batch Id: \"'+batchId+'\"');
        if(String.isBlank(batchId)) {
            List<AsyncApexJob> emptySet = new List<AsyncApexJob>();
            return emptySet;
        }
        String returnString = '';
        //batchId = '707VE00001pfoMoYAI';
        List<AsyncApexJob> results = [SELECT Id, NumberOfErrors, JobItemsProcessed, TotalJobItems, Status FROM AsyncApexJob WHERE parentJobId =: batchId];
        for(AsyncApexJob result: results) {
            returnString = 'Status: '+result?.Status+' | Errors: '+result?.NumberOfErrors+' | ProcessedItems: '+result?.JobItemsProcessed+' | TotalJobitems: '+result?.totalJobitems+'\n';
        }
        System.debug('Batch results: '+returnString);
        return results;
    }

    private static String generateFilterSegment(String field, String value, String comparisonOperator) {
        List<String> validComparisonOps = new List<String>{'=', '!=', 'LIKE'};

        if(!validComparisonOps.contains(comparisonOperator)) {
            throw new attendeeManagerLWCControllerException('attendeeManagerLWCController.generateFilterSegment error: Invalid comparison operator value');
        }
        
        //Format for 'LIKE' statement requires wildcard and spacing around comparison op
        String wildcard = comparisonOperator == 'LIKE' ? '%': '';
        String spacing = comparisonOperator == 'LIKE' ? ' ': '';

        return field + spacing + comparisonOperator + spacing + '\'' + wildcard + value + wildcard + '\' ' + 'OR';
    }

    private static String generateLikeFilterSegment(String field, String value) {
        //Format for 'LIKE' statement requires wildcard and spacing around comparison op
        String wildcard = '%';
        String spacing = ' ';

        return field + spacing + 'LIKE' + spacing + '\'' + wildcard + value + wildcard + '\' ' + 'AND';
    }

    @AuraEnabled
    public static string getTabs(){
        try {
            List<Map<String, String>> tabData = new List<Map<String, String>>();

            for(Attendee_Manager_Tabs__mdt tab: [
                SELECT Id, Title__c, Default_Tab__c, Ordering_Position__c, Parent_Tab_Id__c,
                Rank__c, Label, Recommended_Statuses__c, Status_Values__c 
                FROM Attendee_Manager_Tabs__mdt
            ]) {
                String defaultTab = 'false';
                String order = '100';

                String tabId = tab.Label == null ? '' : tab.Label;
                String rank = tab.Rank__c == null ? '' : tab.Rank__c;
                String tabTitle = tab.Title__c == null ? '' : tab.Title__c;
                String parent = tab.Parent_Tab_Id__c == null ? '' : tab.Parent_Tab_Id__c;
                String filterValues = tab.Status_Values__c == null ? '' : tab.Status_Values__c;
                String recommendedStatuses = tab.Recommended_Statuses__c == null ? '' : tab.Recommended_Statuses__c;

                if(tab.Default_Tab__c) defaultTab = 'true';
                if(tab.Ordering_Position__c != null) order = String.valueOf(tab.Ordering_Position__c);

                Map<String, String> tabMap = new Map<String, String> {
                    'tabId' => tabId,
                    'rank' => rank,
                    'tabTitle' => tabTitle,
                    'parent' => parent,
                    'defaultTab' => defaultTab,
                    'order' => order,
                    'filterValues' => filterValues,
                    'recommendedStatuses' => recommendedStatuses
                };
                tabData.add(tabMap);
            }

            return JSON.serialize(tabData);
        } catch (Exception e) {
            System.debug('Attendee Manager getTabs error: '+e.getMessage());
            throw new AuraHandledException(e.getMessage());
        }
    }

    @AuraEnabled
    public static string getFields(){
        try {
            List<Map<String, String>> fieldData = new List<Map<String, String>>();

            for(Attendee_Manager_Field__mdt field: [
                SELECT Id, Label, API_Name__c, Column__c, Filterable__c, Filter_Type__c, 
                Label_API_Name__c, Short_Label__c, Sortable__c, Column_Position__c, Type__c 
                FROM Attendee_Manager_Field__mdt
                WHERE Active__c = true
            ]) {
                String column = 'false';
                String filterable = 'false';
                String sortable = 'false';
                String position = '100';

                String label = field.Label == null ? '' : field.Label;
                String type = field.Type__c == null ? '' : field.Type__c;
                String apiName = field.API_Name__c == null ? '' : field.API_Name__c;
                String shortLabel = field.Short_Label__c == null ? '' : field.Short_Label__c;
                String filterType = field.Filter_Type__c == null ? '' : field.Filter_Type__c;
                String labelApiName = field.Label_API_Name__c == null ? '' : field.Label_API_Name__c;
                if(field.Column_Position__c != null) position = String.valueOf(field.Column_Position__c);

                if(field.Column__c) column = 'true';
                if(field.Filterable__c) filterable = 'true';
                if(field.Sortable__c) sortable = 'true';

                Map<String, String> fieldMap = new Map<String, String> {
                    'label' => label,
                    'type' => type,
                    'column' => column,
                    'apiName' => apiName,
                    'sortable' => sortable,
                    'filterable' => filterable,
                    'shortLabel' => shortLabel,
                    'filterType' => filterType,
                    'columnPosition' => position,
                    'labelApiName' => labelApiName
                };
                fieldData.add(fieldMap);
            }

            return JSON.serialize(fieldData);
        } catch (Exception e) {
            System.debug('Attendee Manager getFields error: '+e.getMessage());
            throw new AuraHandledException(e.getMessage());
        }
    }

    @AuraEnabled
    public static Id bulkUpdate(List<String> ids, List<String> updates, List<Object> targetedUpdates){
        Map<String, String> updateMap = new Map<String, String>();
        Map<String, Map<String, String>> targetedUpdatesMap = new Map<String, Map<String, String>>();

        for(String updateObj: updates) {
            String serializedUpdate = JSON.serialize(updateObj);
            String field = serializedUpdate.substringBeforeLast(':').substringAfter('\"');
            String values = serializedUpdate.substringAfterLast(':').substringBefore('\"');
            updateMap.put(field, values);
            System.debug('Serialized update: field'+field+' | Values: '+values);
        }

        System.debug('Updating Ids: '+ids);
        System.debug('Updates Map: '+updateMap);
        System.debug('Targeted Updates Map: '+targetedUpdatesMap);
        String Test = 'Successfully passed';
        try {
            Id JobId = Database.executeBatch(new updateCampaignMembersBatch(ids, updateMap, targetedUpdatesMap));
            return JobId;
        } catch (Exception e) {
            System.debug('Bulk Update Error: '+e.getMessage());
            throw new AuraHandledException(e.getMessage());
        }
    }

    @AuraEnabled
    public static String getPillCounts(String recordId, String tabField, String pgField, String serializedTabStats, String newStatusObj, String activeTab, String activeTabFilter, List<Object> filters, List<Object> likeFilters, List<Object> publicGroups){
        if(!(recordId instanceof Id)) {
            throw new attendeeManagerLWCControllerException('Invalid record Id');
        }

        Map<String, Integer> pillData = new Map<String, Integer>();
        Map<String, Map<String, Integer>> pillDataMap = new Map<String, Map<String, Integer>>();
        Map<String, List<String>> statusMap = new Map<String, List<String>>();
        Map<String, Object> activeTabMap = new Map<String, Object>();
        List<String> activeTabFilterList = new List<String>();
        List<String> groupList = new List<String>();

        //Deserialize & populate public groups array
        groupList = getPGroups(publicGroups);

        //Get list of active tab filter values
        activeTabFilterList = activeTabFilter.removeStart('\"').removeEnd('\"').split(',', -1);

        //Populate status map
        statusMap = getStatusMap(newStatusObj);

        if(!hasSameElements(statusMap.get(activeTab), activeTabFilterList) && statusMap.keySet().contains(activeTab)) {
            statusMap.put(activeTab, activeTabFilterList);
        }

        String allFilters = '';

        if(!filters.isEmpty())
            allFilters += getFilterString('equals', filters);

        if(!likeFilters.isEmpty())
            allFilters += getFilterString('LIKE', likeFilters);

        try {
            //Aggregate query returns record counts grouped by all status and assigned to combinations
            String queryString = '''
                SELECT Status, Assigned_To__c, COUNT(Id) num FROM CampaignMember
                WHERE CampaignId = '${recordId}'${allFilters}
                GROUP BY Status, Assigned_To__c
            '''.template(new Map<String, Object> {
                'allFilters' => allFilters,
                'recordId' => recordId
            });

            AggregateResult[] results = Database.query(queryString);

            Integer counter = 0;

            //Place query results into map
            for(AggregateResult result: results) {
                String status = (String) result.get('Status');
                String assignedTo = (String) result.get('Assigned_To__c');
                Integer count = (Integer) result.get('num');
                
                counter += 1;

                //Populate pill data map
                if(pillDataMap.keySet().contains(status)) {
                    pillDataMap.get(status).put(assignedTo,count);
                } else {
                    Map<String, Integer> newMap = new Map<String, Integer>();
                    newMap.put(assignedTo, count);
                    pillDataMap.put(status, newMap);
                }
            }

            //Populate pill data with results from aggregate query
            for(String status: statusMap.keySet()) {
                //getCount tabulates counts across field values from statusMap
                Integer totalCount = getCount(pillDataMap, statusMap.get(status));
                Integer pgCount = getCount(pillDataMap, statusMap.get(status), groupList);

                System.debug(':::Populating pill data -> ' + status + 'Total: ' + totalCount);
                System.debug(':::Populating pill data -> ' + status + 'PG: ' + pgCount+'\n');

                pillData.put(status + 'Total', totalCount);
                pillData.put(status + 'PG', pgCount);
            }
        } catch(Exception e) {
            System.debug('getPillCounts Query Error: ' + e);
        }

        return JSON.serialize(pillData);
    }

    private static Boolean hasSameElements(List<String> list1, List<String> list2) {
        if(list1.isEmpty() && list2.isEmpty()) return true;
        if(list1.isEmpty()) return false;

        for(String item: list1) {
            if(!list2.contains(item)) return false;
        }
        
        return true;
    }

    private static Map<String, List<String>> getStatusMap(String serializedStatuses) {
        Map<String, Object> firstStatusMap = new Map<String, Object>();
        Map<String, List<String>> finalStatusMap = new Map<String, List<String>>();
        List<String> valuesList = new List<String>();

        try {
            firstStatusMap = (Map<String, Object>)JSON.deserializeUntyped(serializedStatuses);
        } catch(exception e) {
            throw new attendeeManagerLWCControllerException('getStatusMap error: ' + e);
        }
        
        for(String tab: firstStatusMap.keySet()) {
            valuesList = JSON.serialize(firstStatusMap.get(tab)).removeStart('[\"').removeEnd('\"]').split('\",\"', -1);
            finalStatusMap.put(tab, valuesList);
        }

        return finalStatusMap;
    }

    private static List<String> getPGroups(List<Object> publicGroups) {
        List<String> groupList = new List<String>();

        for(Object publicGroup: publicGroups) {
            String serializedGroup = JSON.serialize(publicGroup);
            String field = serializedGroup.substringBeforeLast(':').substringBetween('\"');
            String values = serializedGroup.substringAfterLast(':').substringBetween('\"');
            //Split by comma delimiter
            groupList = values.split(',', -1);
        }

        return groupList;
    }

    //Tabulates count given aggregated data Map and list of statuses
    private static Integer getCount(Map<String, Map<String, Integer>> pillDataMap, List<String> statusList) {
        Integer count = 0;

        //Iterate through data
        for(String status: pillDataMap.keySet()) {
            //Skip this status if its not in the statusList
            if(!statusList.contains(status)) {
                continue;
            }
            for(String assignedTo: pillDataMap.get(status).keySet()) {
                count += pillDataMap.get(status).get(assignedTo);
            }
        }
        return count;
    }

    //Tabulates count given aggregated data Map, list of statuses, and list of public groups
    private static Integer getCount(Map<String, Map<String, Integer>> pillDataMap, List<String> statusList, List<String> groupList) {
        Integer count = 0;
        if(groupList.isEmpty()) return count;
        
        //Iterate through data
        for(String status: pillDataMap.keySet()) {
            //Skip this status if its not in the statusList
            if(!statusList.contains(status)) {
                continue;
            }
            for(String assignedTo: pillDataMap.get(status).keySet()) {
                //Skip this Assigned To count if its not in the groupList
                if(!groupList.contains(assignedTo)) {
                    continue;
                }
                count += pillDataMap.get(status).get(assignedTo);
            }
        }

        return count;
    }

    public class attendeeManagerLWCControllerException extends Exception {}
}