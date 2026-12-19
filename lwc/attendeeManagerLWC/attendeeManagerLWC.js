import { LightningElement, api, track, wire } from 'lwc';
import LightningConfirm from 'lightning/confirm';
import { ShowToastEvent } from "lightning/platformShowToastEvent";
import { loadStyle } from 'lightning/platformResourceLoader';
import attendeemanagercss from '@salesforce/resourceUrl/attendeemanagercss';
import updateRecords from '@salesforce/apex/attendeeManagerLWCController.updateRecords';
import deleteRecords from '@salesforce/apex/attendeeManagerLWCController.deleteRecords';
import bulkUpdate from '@salesforce/apex/attendeeManagerLWCController.bulkUpdate';
import getPicklistValues from '@salesforce/apex/attendeeManagerLWCController.getPicklistValues';
import getUserPublicGroups from '@salesforce/apex/attendeeManagerLWCController.getUserPublicGroups';
import getPillCounts from '@salesforce/apex/attendeeManagerLWCController.getPillCounts';

import getTabs from '@salesforce/apex/attendeeManagerLWCController.getTabs';
import getFields from '@salesforce/apex/attendeeManagerLWCController.getFields';


export default class AttendeeManagerLWC extends LightningElement {
    @api recordId;
    @api sObjectName;

    @track filters = [];
    @track selectedStatusFilters = [];
    @track statusFilterValues = [];

    publicGroups = '';
    statusValueMap = new Map();
    updatedStatusValue = '';
    updatedCompCommentsValue = '';
    //statusFilterRichText = '';
    selectedStatusFilterList = '';
    isStatusFilterOpen = false;
    isStatusUpdateOpen = false;
    showFilterDropdown = false;
    showSettingsDropdown = false;
    showInfoDropdown = false;
    showUpdateDropdown = false;
    paginationSetting = true;
    //newAttendeeStatus = '';
    updates = [];
    isLoading = true;
    updateDisabled = true;
    deleteDisabled = true;

    statusComboboxLabel = 'Recommended Statuses';
    showAllStatuses = false;

    // nameFilterValue = '';
    // emailFilterValue = '';
    // rmFilterValue = '';
    // entityFilterValue = '';
    // billTypeFilterValue = '';
    // iqadFilterValue = '';

    batchJobId = '';
    isBatchComplete = true;
    batchProgressPercentage;
    interval;
    picklistData;

    currentTab = 'hostPending';
    @track currentPrimaryTab = 'hostReview';
    lastHostTab = 'hostPending';
    lastComplianceTab = 'compliancePending';
    lastEventsTab = 'eventsPendingReg';
    @track lastTabObj = {};

    @track pillData = ''
    
    //Holds filter pills
    @track
    filterPillsObj = [];

    @track
    textFilterFields = [];

    @track
    multiselectFilterValuesObj = {};

    selectedIds = [];
    selectedFilters = [];
    likeFilters = [];

    hasNotRendered = true;
    dtRendered = false;


    //::::::Data::::::
    tabField = 'Status';
    pgField = 'Assigned_To__c';

    //:::Tab data will come from one metadata object
    //:::Process & populate primary/secondaryTabsDataObj 
    @track
    primaryTabsDataObj = [];

    @track
    secondaryTabsDataObj = [];

    @track
    fields = [];

    @track
    statuses = {};

    @track
    updateOptions = {};

    //Maps field labels for update pills
    //:::FIX:::
    updateFieldsLabels = {
        Status: "Status",
        Compliance_Comments__c: "Compliance Comments"
    }

    //::::::Lifecycle Hooks::::::
    async connectedCallback() {
        console.log('In attendee manager');
        console.log('filter options: '+ this.statusFilterValues);
        try {
            this.selectedRows = [];
            loadStyle(this, attendeemanagercss);

            await this.populateTabs();
            await this.populateFields();

            this.populateFilterPillsObj();
            this.populateTextFilterFields();
            this.populatePicklistValues();
            //Set Public Groups before getting pill data
            this.setPublicGroups();
        } catch(e) {
            console.error('Custom datatable: Error loading css stylesheet -> '+e);
        }
        
        try {
            this.populateDefaultTabs();

        } catch(e) {
            console.log(`populateDefaultTabs error: ${e}`);
        }
        this.setStatusFilter(this.currentTab);
        this.setPillCounts();
    }

    async populatePicklistValues() {
        let multiselectNames = this.getMultiselectApiNames();
        console.log('multiselect names: '+multiselectNames);
        this.picklistData = await getPicklistValues({
            objectToQuery: 'CampaignMember',
            apiNames: multiselectNames
        })
    }

    // Returns all multiselect filter field's api name 
    // concatenated with ';' delimeter
    getMultiselectApiNames() {
        let apiNames = this.fields.reduce((acc, curr) => {
            if(curr.filterable && curr.filterType === 'Multiselect') 
                return `${acc === ''? curr.apiName: acc+';'+curr.apiName}`;
            return acc;
        }, '');
        //return apiNames;
        console.log(`getMultiselectApiNames: ${apiNames}`);
        return apiNames;
    }

    renderedCallback() {
        try {
            if(this.hasNotRendered) {
                this.setActiveTabs(this.currentTab);
                this.hasNotRendered = false;
            }
        } catch(e) {
            console.log('Error setting active tab: '+e);
        }
    }

    //::::::Pre-populators::::::
    // Populates tabs from Attendee_Manager_Tabs__mdt object
    async populateTabs() {
        try {
            const tabDataStr = await getTabs();
            const tabData = JSON.parse(tabDataStr);

            console.log('POPULATETABS data: '+tabDataStr);
            for(const tab of tabData) {
                const isDefault = tab['defaultTab'] === 'true' ? true : false;
                const order = parseInt(tab['order']) === NaN ? 100 : parseInt(tab['order']);
                const tabId = tab['tabId'];
                const statuses = tab['filterValues'].split(';');
                const recommendedStats = tab['recommendedStatuses'].split(';');

                if(tab['rank'] === 'Primary') {
                    let tabObj = {
                        tabId: tab['tabId'],
                        tabTitle: tab['tabTitle'],
                        order: order,
                        defaultTab: isDefault,
                        pillPGValue: '',
                        pillTotalValue: '',
                        showPills: false,
                        showGroupPill: false,
                        showNonPGPill: false
                    };

                    this.primaryTabsDataObj = [
                        ...this.primaryTabsDataObj,
                        tabObj
                    ];
                } else if(tab['rank'] === 'Secondary') {
                    let tabObj = {
                        tabId: tab['tabId'],
                        parent: tab['parent'],
                        tabTitle: tab['tabTitle'],
                        filterValues: tab['filterValues'],
                        order: order,
                        defaultTab: isDefault,
                        recommendedValues: tab['recommendedStatuses'],
                        pillPGValue: '',
                        pillTotalValue: '',
                        showGroupPill: false,
                        showNonPGPill: false
                    };
                    this.secondaryTabsDataObj = [
                        ...this.secondaryTabsDataObj,
                        tabObj
                    ];
                    this.statuses[tabId] = statuses;
                    this.updateOptions[tabId] = recommendedStats;
                }

                //Use order to sort tabs ascending
                this.primaryTabsDataObj.sort((a, b) => a.order - b.order);
                // this.primaryTabsDataObj = [...sortedPrimary];
                this.secondaryTabsDataObj.sort((a, b) => a.order - b.order);

                console.log('POPULATETABS tabId: '+tab['tabId']);
                console.log('POPULATETABS statuses: '+statuses[0]);
                console.log('POPULATETABS recommended: '+recommendedStats[0]);
            }
        } catch(e) {
            console.log('POPULATETABS error: '+e)
        }
    }

    // Populates fields from Attendee_Manager_Fields__mdt object
    async populateFields() {
        try {
            const fieldDataStr = await getFields();
            let fieldData = JSON.parse(fieldDataStr);
            
            for (const field of fieldData) {
                const isColumn = field['column'] === 'true' ? true : false;
                const columnPosition = parseInt(field['columnPosition']) === NaN ? 100 : parseInt(field['columnPosition']);
                const isFilterable = field['filterable'] === 'true' ? true : false;
                const isSortable = field['sortable'] === 'true' ? true : false;
                
                let fieldObj = {
                    type: field['type'],
                    label: field['label'],
                    apiName: field['apiName'],
                    filterType: field['filterType'],
                    shortLabel: field['shortLabel'],
                    labelApiName: field['labelApiName'],
                    columnPosition: columnPosition,
                    column: isColumn,
                    filterable: isFilterable,
                    sortable: isSortable
                }

                // this.fields.push(fieldObj);
                this.fields = [
                    ...this.fields,
                    fieldObj
                ];

                this.fields.sort((a, b) => a.columnPosition - b.columnPosition);
    
                console.log('POPULATEFIELDS field label: '+field['label']);
            }
            console.log('POPULATEFIELDS data: '+fieldData);
        } catch(e) {
            console.log('POPULATEFIELDS error: '+e)
        }

    }

    //Populates filter pills object on lwc load
    populateFilterPillsObj() {
        let newTileArray = [];
        for(const field of this.fields) {
            if(!field.filterable) continue;
            //:::FIX:::
            newTileArray.push({
                id: `${field.apiName === 'RM_Primary_from_Entity__r_Name' ? 'RM_Primary_from_Entity__r.Name':field.apiName}`,
                title: `<strong>${field.shortLabel === '' ? field.label : field.shortLabel}: </strong>`,
                value: ''
            });
        }
        this.filterPillsObj = [...newTileArray];
    }

    // Populates ui text input field objects
    populateTextFilterFields() {
        let textFilterFieldsTemp = [];
        console.log('Populating txt filter field: '+JSON.stringify(this.fields));
        for(const field of this.fields) {
            console.log('Populate txt filter field: '+JSON.stringify(field));
            if(!field.filterable || !(field.filterType === 'Text_Search')) 
                continue;
            textFilterFieldsTemp.push({
                label: `${field.shortLabel === '' ? field.label : field.shortLabel}`,
                apiName: `${field.apiName === 'RM_Primary_from_Entity__r_Name' ? 'RM_Primary_from_Entity__r.Name':field.apiName}`,
                value: ''
            });
        }
        this.textFilterFields = [...textFilterFieldsTemp];
    }

    //::::::Getters::::::
    get primaryTabsData() {
        return this.primaryTabsDataObj;
    }

    //Dynamically populated based on primary tab
    get secondaryTabsData() {
        console.log('Loading secondary tabs...');
        setTimeout(() => this.setButtonStates());
        let secondaryTabs = [];
        for(let index in this.secondaryTabsDataObj) {
            const tab = this.secondaryTabsDataObj[index];
            console.log(`Looking at tab => ${JSON.stringify(tab)}`);
            //Gather tabs belonging to current primary tab
            if(tab.parent === this.currentPrimaryTab) {
                console.log(`Pushing tab => ${tab.tabId}`);
                secondaryTabs.push(tab);
            }
        }
        return secondaryTabs;
    }

    get updatePills() {
        let updatePills = [];
        //Go through updates array
        for (let index in this.updates) {
            let id = this.updates[index].substring(0, this.updates[index].indexOf(':'));
            //Get updated field label
            let title = this.updateFieldsLabels[id];
            let value = this.updates[index].substring(this.updates[index].indexOf(':')+1, this.updates[index].length);
            console.log(`update pills: id: ${id}, title: ${title}, value: ${value}`);
            updatePills.push({
                id: id,
                title: `<strong>${title}: </strong>`,
                value: value
            })
        }
        return updatePills;
    }

    //Dynamically populated columns from field data
    get columns() {
        // console.log(':::Parent Getting columns: '+JSON.stringify(this.fields));
        let columns = [];
        for(const field of this.fields) {
            console.log(':::Parent Getting columns: '+JSON.stringify(field));
            //Skip field if not supposed to be a column
            // or type is missing or not supported
            if(!field.column || field.type === '' || 
            (field.type !== 'Text' && field.type !== 'Email' && field.type !== 'URL') ||
            (field.type === 'URL' && field.labelApiName === '')) {
                continue;
            }
            console.log(':::Parent populating column: ');
            if(field.type === 'url') {
                columns.push({
                    label: field.label === '' ? field.apiName : field.label,
                    fieldName: field.apiName,
                    type: field.type, 
                    sortable: field.sortable,
                    typeAttributes: { 
                        label: {
                            fieldName: field.labelApiName
                        }, 
                        target: '_blank' 
                    }
                });
            } else {
                columns.push({
                    label: field.label === '' ? field.apiName : field.label,
                    fieldName: field.apiName,
                    type: field.type,
                    sortable: field.sortable
                });
            }
        }
        console.log(':::Parent Get returning columns: '+JSON.stringify(columns));
        return columns;
    }

    get filterPills() {
        let activeFilterPills = [];

        for(let tile of this.filterPillsObj) {
            if(tile.value !== '') 
                activeFilterPills.push(tile);
        }
        
        try {
            //Spacer div keeps lines under prim. & sec tabs maintains proper sizing
            if(activeFilterPills.length > 0) {
                this.setSpacerSmall();
            } else {
                this.setSpacerLarge();
            }
        } catch(e) {
            console.log('Error setting spacer: '+e);
        }

        return activeFilterPills;
    }

    get updateCtaText() {
        if(this.selectedIds.length === 0) {
            return "Select Attendees"
        } else if(this.updates.length === 0) {
            return "Add Updates"
        } else {
            return "Update"
        }
    }

    setSpacerLarge() {
        //Try using ref again, didn't work for some reason
        // let spacer = this.template.querySelector('[data-space]');
        // if(!spacer.classList.contains('spacer-large')) {
        //     spacer.classList.add('spacer-large');
        //     spacer.classList.remove('spacer');
        // }
    }

    setSpacerSmall() {
        let spacer = this.template.querySelector('[data-space]');
        if(!spacer.classList.contains('spacer')) {
            spacer.classList.add('spacer');
            spacer.classList.remove('spacer-large');
        }
    }

    //Populates statuses available in combobox
    get statusComboboxOptions() {
        let newOptions = [];
        //If user chose to show all statuses
        if(this.showAllStatuses) {
            //Accumulate statuses from every tab
            for(let tab in this.updateOptions) {
                newOptions = [...newOptions, ...this.updateOptions[tab]];
            }
            newOptions = [...new Set(newOptions)];
        //Default setting
        } else {
            //Show recommended statuses for current tab
            newOptions = this.updateOptions[this.currentTab];
        }
        //Format data for combobox
        let formattedArr = newOptions?.reduce(
        (acc, curr) => {
            return [...acc, { value: curr, label: curr}];
        }, [])
        return formattedArr;
    }

    get statusFilterRichText() {
        console.log('::: Status filter val: is array: '+ Array.isArray(this.filters) +' || length: '+this.filters.length);
        let statusFilterVal = '';
        
        //Get the same status filters being passed to the datatable
        for(let filter of this.filters) {
            if (filter.hasOwnProperty('Status')) statusFilterVal = filter['Status'];
            console.log('filter name -> '+JSON.stringify(filter));
        }

        console.log('::: Status filter val: '+statusFilterVal);
        if(statusFilterVal === '' || statusFilterVal === undefined) {
            return 'No filters selected';
        }

        if(statusFilterVal.indexOf(',') === -1) {
            return '<div>Selected Status:</div><strong>' + statusFilterVal + '</strong>';
        } else {
            let returnStr = '<div>Selected Statuses:</div><strong>';
            let statusArr = statusFilterVal.split(',');
            statusArr.map((curr, i, arr) => {
                if(i < arr.length-1) {
                    returnStr += curr + '</strong>, <strong>';
                } else {
                    returnStr += curr + '</strong>'
                }
            });
            return returnStr;
        }
    } 

    get statusUpdateRichText() {
        console.log('In update rich text');
        if(this.updatedStatusValue !== '') {
            return `<strong>${this.updatedStatusValue}</strong>`;
        } else {
            return '';
        }
    }

    //::::::Handlers::::::
    //When tab is clicked...
    populateDefaultTabs() {
        //Iterate through secondary tabs
        for(let index in this.secondaryTabsDataObj) {
            const secondaryTab = this.secondaryTabsDataObj[index];
            //If lastTabObj has no default tab set for the current parent
            //Set current tab as default
            console.log('Looking at secondary tab: '+JSON.stringify(secondaryTab));
            if(!this.lastTabObj.hasOwnProperty(secondaryTab.parent)) {
                console.log(`:::No property found -> Populating last tab: Parent tab: ${secondaryTab.parent} child: ${secondaryTab.tabId}`);
                this.lastTabObj[secondaryTab.parent] = secondaryTab.tabId;
                continue;
            }
            if(secondaryTab.default) {
                console.log(`:::Default found -> Populating last tab: Parent tab: ${secondaryTab.parent} child: ${secondaryTab.tabId}`);
                this.lastTabObj[secondaryTab.parent] = secondaryTab.tabId;
            }
        }
        this.lastTabObj = { ...this.lastTabObj };
        console.log(`lastTabObj is ${JSON.stringify(this.lastTabObj)}`);
    }

    getLastTab(parent) {
        console.log('Looking at last tab: '+JSON.stringify(this.lastTabObj));
        console.log('Parent: '+parent);
        console.log('Returning -> '+this.lastTabObj[parent]);
        if(this.lastTabObj.hasOwnProperty(parent)) {
            return this.lastTabObj[parent];
        }
    }

    handleActiveTab(event) {
        let newTab = event?.currentTarget?.dataset?.tabid;
        let primaryTabChanged = false;
        let primaryTabSelected = false;

        console.log("\n:::TAB CHANGE: new tab -> "+newTab);
        this.isLoading = true;
        this.dtRendered = false;

        try {
            //Has primary tab been selected...
            for(let primaryTab of this.primaryTabsDataObj) {
                const tabId = primaryTab.tabId;
                if(newTab === tabId) {
                    //If so, set as current primary tab
                    //Open the default or last opened secondary
                    primaryTabSelected = true;
                    this.currentPrimaryTab = newTab;
                    newTab = this.getLastTab(tabId);
                }
            }
            //If secondary tab has been selected...
            if(!primaryTabSelected) {
                console.log("Setting secondary tab as active->"+newTab);
                //Get parent tab id
                const parentTab = this.secondaryTabsDataObj.reduce(
                    (prev, curr) => curr.tabId === newTab ? curr.parent : prev + '', ''
                );
                this.lastTabObj[parentTab] = newTab;
            }
            this.setActiveTabs(newTab)

            //Change the status combobox & refresh datatable
            this.setStatusFilter(newTab);
            if(primaryTabChanged) {
                this.setPrimaryPillVisibility();
            }
            //Reset updates and deselect records
            this.updates = [];
            this.updatedStatusValue = '';
            this.updatedCompCommentsValue = '';
            this.selectedIds = [];
            //Reset buttons and refresh data
            this.setButtonStates();
            this.setPillCounts();
            this.refreshDatatable();
        } catch(e) {
            console.log('handleActiveTab error: '+e);
        }
        //console.log('In handleActiveTab After dt refresh...');
        console.log("Exiting handleActiveTab: "+this.currentTab +'\nop:'+ JSON.stringify(ops) + '\nmap val: '+this.statusValueMap?.get('1'));
    }

    //Sets tab given in parameter to active
    //newTab must be a secondaryTabsDataObj "tabid"
    setActiveTabs(newTab) {
        //Get parent tab id
        const parentId = this.secondaryTabsDataObj.reduce(
            (prev, curr) => curr.tabId === newTab ? curr.parent : prev + '', ''
        );
        const selector = `[data-tabid=\'${newTab}\']`;
        const parentSelector = `[data-tabid=\'${parentId}\']`;
        console.log('in setActiveTabs -> newTab selector: '+selector);

        //Clear all active tabs
        let allTabsNodeObj = this.template.querySelectorAll('[data-tabid]');
        let allTabs = [...allTabsNodeObj];
        allTabs.map((element) => {
            if(element.classList.contains('activeTab')) {
                element.classList.remove('activeTab');
                console.log('Removed activeTab from '+element.dataset.tabid);
            }
        });

        //Set parent tab to active
        let parentTab = this.template.querySelector(parentSelector);
        if(!parentTab.classList.contains('activeTab')) {
            parentTab.classList.add('activeTab');
            console.log('Added activeTab to '+parentTab.dataset.tabid);
        }

        //Make new tab active
        //SetTimeout so tabs can render before querySelector
        setTimeout(() => { 
            let newTabElement = this.template.querySelector(selector);
            newTabElement.classList.add('activeTab'); 
        });
    }

    setStatusFilter(currTab) {
        //Reset selected filters after tab change
        this.selectedStatusFilters = [];
        this.statusFilterValues = [];

        this.currentTab = currTab;
        const statusOptions = this.statuses[this.currentTab];

        this.statusValueMap = new Map();
        console.log('handleActiveTab options: ' + JSON.stringify(statusOptions.join(',')));

        let ops = statusOptions.reduce(
            (acc, curr, i) => {
                let statusIndex = i.toString()
                //console.log('\nhandleActiveTab populating statuses: '+statusIndex);
                this.selectedStatusFilters.push(statusIndex);
                this.statusValueMap.set(statusIndex, curr);
                return [...acc, { value: statusIndex, label: curr}];
            }, []
        );

        this.statusFilterValues = [...ops];
        this.updateFilter(this.tabField, statusOptions.join(','));
        //Prevents refreshing before component is connected
        console.log(`has dt rendered? ${this.dtRendered? 'yes':'no'}`);
        if(this.dtRendered) {
            console.log('setStatusFilter calling refresh method...');
            //this.refreshDatatable();
            setTimeout(() => this.refreshDatatable());
        }
    }

    //Show spinner when datatable is loading
    handleDTLoading(event) {
        this.isLoading = true;
        console.log('Child DT is loading...');
    }

    handleDTLoadDone() {
        this.isLoading = false;
        console.log('Child DT finished loading');
    }

    //When c-custom-datatable renders...
    handleDTRender() {
        if(this.dtRendered) {
            return;
        }
        this.dtRendered = true;
        this.isLoading = false;
        console.log('Child DT rendered');
    }

    //When row is selected...
    handleRowSelection(event) {
        try{
            this.selectedIds = [...event.detail];
            this.setButtonStates();
        } catch(e) {
            console.log('handleRowsSelection error: '+e);
        }
        console.log('parent handling row selection -> selectedIds: ' + JSON.stringify(this.selectedIds));
    }

    //When recommended/all statuses is toggled...
    handleStatusToggle() {
        console.log('Toggling status options...');
        console.log(`showAllStatuses: ${this.showAllStatuses} | this.statusComboboxLabel: ${this.statusComboboxLabel}`);
        if(this.showAllStatuses) {
            this.showAllStatuses = false;
            this.statusComboboxLabel = 'Recommended Statuses';
            console.log('Change to show recommended statuses');
        } else {
            this.showAllStatuses = true;
            this.statusComboboxLabel = 'All Statuses';
            console.log('Change to show all statuses');
        }
    }

    //When status update combobox value changes...
    handleStatusComboboxChange(event) {
        let newStatus = event.detail.value;
        let newUpdates = this.updates.filter((val) => val.substring(0, val.indexOf(':')) !== 'Status');
        newUpdates.push('Status:'+newStatus);
        this.updatedStatusValue = newStatus;
        this.updates = [...newUpdates];
        this.setButtonStates();
        console.log('handleStatusComboboxChange: updates:'+JSON.stringify(this.updates));
    }

    //When status update combobox value changes...
    handleCommentUpdateChange(event) {
        try {
            let newCompComments = event.detail.value;
            console.log(`Adding compliance comments: ${newCompComments}`);
            let newUpdates = this.updates.filter((val) => val.substring(0, val.indexOf(':')) !== 'Compliance_Comments__c');
            if(newCompComments !== '') newUpdates.push('Compliance_Comments__c:'+newCompComments);
            this.updatedCompCommentsValue = newCompComments;
            this.updates = [...newUpdates];
            this.setButtonStates();
        } catch(error) {
            console.log(`handleCommentUpdateChange error: ${error}`);
        }
        console.log('handleCommentUpdateChange: updates:'+JSON.stringify(this.updates));
    }

    handleRefresh() {
        this.refreshDatatable();
        this.setPillCounts();
    }

    //:::FILTER HANDLERS:::
    get multiselectFilterFields() {
        let multiselectFields = [];
        for(const field of this.fields) {
            if(!field.filterable || field.filterType !== 'Multiselect') continue;
            multiselectFields.push({
                label: field.label,
                apiName: field.apiName,
                options: this.multiselectFilterOptions(field.apiName),
                values: this.multiselectFilterValues(field.apiName)
            });
        }
        console.log(`Multiselect fields: ${JSON.stringify(multiselectFields)}`);
        return multiselectFields;
    }

    multiselectFilterOptions(fieldApiName) {
        let options = [];

        for (const picklistValue of this.picklistData) {
            if(picklistValue.EntityParticle.QualifiedApiName !== fieldApiName) continue;
            options.push({
                label: picklistValue.Label,
                value: picklistValue.Value
            });
        }
        
        console.log(`Multiselect options: ${JSON.stringify(options)}`);
        return options;
    }

    multiselectFilterValues(fieldApiName) {
        if(this.multiselectFilterValuesObj.hasOwnProperty(fieldApiName)) 
            return this.multiselectFilterValuesObj[fieldApiName];
        return [];
    }

    multiselectFilterChange(event) {
        try {
            let newValues = event?.detail?.value;
            let fieldApiName = event?.currentTarget?.dataset?.filterid;
            let newValuesString = '';
            console.log('Handling multiselect filter change... \nNew Val type: '+typeof newValues+'new val: '+newValues);

            if(newValues.length > 0) {
                for(let value of newValues) {
                    newValuesString += value + ',';
                }
                newValuesString = newValuesString.slice(0, newValuesString.length-1);
            }

            this.multiselectFilterValuesObj[fieldApiName] = [...newValues];

            //Update active filters
            this.updateFilter(fieldApiName, newValuesString);
            this.setPillCounts();
            this.updateFilterTiles(fieldApiName, newValuesString);
        } catch(e) {
            console.error('Error: Handle assigned to filter change -> '+e);
        }
    }

    handleTextSearch(event) {
        try {
            let fieldApiName = event?.currentTarget?.dataset?.filterid;
            let newValue = event?.detail?.value;
            //this.updateLikeFilter(fieldApiName, newValue);
            this.updateLikeFilter(fieldApiName, newValue);
        } catch(e) {
            console.log(`handleTextSearch Error: ${e}`);
        }
    }

    //Called when filter tile is closed
    //:::FIX:::
    handleFilterRemoval(event) {
        console.log('Removing filter 2: '+JSON.stringify(event?.currentTarget?.dataset));
        let removedFilter = event?.currentTarget?.dataset?.tileid;

        let isLikeFilter = false;
        for(const field of this.fields) {
            if(field.apiName !== `${removedFilter === 'RM_Primary_from_Entity__r.Name' ? 'RM_Primary_from_Entity__r_Name':removedFilter}`) continue;
            if(field.filterType === 'Text_Search') isLikeFilter = true;
        }

        if(isLikeFilter) {
            this.updateLikeFilter(removedFilter, '');
        } else {
            this.updateFilter(removedFilter, '');
            this.multiselectFilterValuesObj[removedFilter] = [];
        }
        this.setPillCounts();
        this.updateFilterTiles(removedFilter, '');
    }

    //:::FIX:::
    handleUpdateRemoval(event) {
        console.log('Removing update: '+JSON.stringify(event?.currentTarget?.dataset));
        let removedUpdate = event?.currentTarget?.dataset?.pillid;
        let newUpdates = this.updates.filter((val) => val.substring(0, val.indexOf(':')) !== removedUpdate);
        this.updates = [...newUpdates];
        if(removedUpdate === 'Status') this.updatedStatusValue = '';
        if(removedUpdate === 'Compliance_Comments__c') this.updatedCompCommentsValue = '';
    }

    //When "Status" filter is changed...
    //:::FIX:::
    handleStatusFilterChange(event) {
        console.log('Handling status filter change...');
        const newValue = String(event?.detail?.value);
        console.log('new value: '+newValue);
        let splitVals = [];

        //Check for multiple values before splitting by delimeter
        if(newValue.indexOf(',') !== -1) {
            splitVals = newValue.split(',');
        } else {
            splitVals = newValue;
        }

        console.log('option: '+splitVals);

        //Get comma seperated status values
        let filterValString = this.getCSVStatuses(splitVals);

        //Update active filters
        this.updateFilter('Status', filterValString);
        
        this.selectedStatusFilters = [...splitVals];
        this.setPillCounts();

        console.log('selected filters: '+JSON.stringify(this.filters));
    }

    //When "Assigned to" filter is changed...
    // handleAssignedToChange(event) {
    //     try {
    //         let newValues = event?.detail?.value;
    //         let newValuesString = '';
    //         console.log('Handling assigned to filter change... \nNew Val type: '+typeof newValues+'new val: '+newValues);

    //         if(newValues.length > 0) {
    //             for(let value of newValues) {
    //                 newValuesString += value + ',';
    //             }
    //             newValuesString = newValuesString.slice(0, newValuesString.length-1);
    //         }

    //         this.assignedToValues = [...newValues];
    
    //         //Update active filters
    //         this.updateFilter('Assigned_To__c', newValuesString);
    //         this.setPillCounts();
    //         this.updateFilterTiles('Assigned_To__c', newValuesString);
    //     } catch(e) {
    //         console.error('Error: Handle assigned to filter change -> '+e);
    //     }
    // }

    handleDropdownClose() {
        this.showFilterDropdown = false;
    }

    async handleDeleteConfirmation() {
        await LightningConfirm.open({
            message: `Are you sure you want to delete ${this.selectedIds.length} attendee${this.selectedIds.length>1?'s?':'?'}`,
            variant: 'headerless',
            label: 'Delete attendees',
            theme: 'warning'
            // setting theme would have no effect
        }).then((result) => {
            if(result) {
                this.handleAttendeeDeletion();
            }
        });
    }

    //::::::Setters::::::

    //Activates or Disables update/delete buttons depending on updates and records selected 
    setButtonStates() {
        console.log('Setting button states\n::updates:'+this.updates.length+'\n::selectedIds:'+this.selectedIds.length);
        let settingsCTA = this.template.querySelector('.update-cta');
        
        //If there are no selected records -> disable all buttons
        if(this.selectedIds.length === 0) {
            this.updateDisabled = true;
            this.deleteDisabled = true;
            settingsCTA.classList.add('disabled-cta');
            return;
        }
        //If there are selected records, but no updates -> disable update, enable delete
        if(this.updates.length === 0) {
            this.updateDisabled = true;
            this.deleteDisabled = false;
            settingsCTA.classList.add('disabled-cta');
            return;
        }
        settingsCTA.classList.remove('disabled-cta');
        //If there are records and updates selected -> enable all buttons
        this.updateDisabled = false;
        this.deleteDisabled = false;
    }

    //Used by string based filters (searching by name, email)
    //Give field to query and string value
    updateLikeFilter(field, value) {
        //:::FIX:::
        let filterFieldFound = false;
        for(const filterField of this.textFilterFields) {
            if(filterField.apiName != field) continue;
            filterField.value = value;
            filterFieldFound = true;
        }

        if(!filterFieldFound) return;

        try {
            console.log('setting like filters -> field: '+field+' val: '+value);

            //Remove the current filter value, if it exists
            let newLikeFilters = this.likeFilters?.filter((likeFilter) => likeFilter?.hasOwnProperty(field) ? false : true);

            //Add the new filter if the value is not empty
            if(value !== '') {
                let newFilterObj = {};
                newFilterObj[field] = value;
                newLikeFilters.push(newFilterObj);
            }

            //Set text input field
            for(const textFilter of this.textFilterFields) {
                if(textFilter.apiName !== field) 
                    continue;
                textFilter.value = value;
            }

            this.likeFilters = [...newLikeFilters];
            this.setPillCounts();
            this.updateFilterTiles(field, value);
        } catch(e) {
            console.error('Error: updateLikeFilter -> '+e);
        }
    }

    updateFilterTiles(field, value) {
        try {
            for(let tile of this.filterPillsObj) {
                if (tile.id === field) {
                    tile.value = this.formattedTileValue(value);
                }
            }
        } catch(e) {
            console.error('Error: updateFilterTiles -> '+e);
        }
    }
 
    //::::::Toggle Methods::::::
    //Toggles hide/show the status dual listbox filter
    // :::FIX:::
    toggleStatusFilter() {
        this.isStatusFilterOpen = this.isStatusFilterOpen ? false : true;
        console.log('toggleStatusFilter selected statuses: '+this.selectedStatusFilters)
    }

    toggleUpdateFilter() {
        this.isStatusUpdateOpen = this.isStatusUpdateOpen ? false : true;
        console.log('toggleStatusUpdate');
    }

    //::::::Dropdowns::::::
    toggleFilterDropdown() {
        let filterCTA = this.template.querySelector('.filter-cta');
        
        if(this.showFilterDropdown) {
            this.showFilterDropdown = false;
            filterCTA.classList.remove('active-cta');
        } else {
            this.closeMenuDropdowns();
            this.showFilterDropdown = true;
            filterCTA.classList.add('active-cta');
        }
    }

    toggleSettingsDropdown() {
        let settingsCTA = this.template.querySelector('.settings-cta');
        
        if(this.showSettingsDropdown) {
            this.showSettingsDropdown = false;
            settingsCTA.classList.remove('active-cta');
        } else {
            this.closeMenuDropdowns();
            this.showSettingsDropdown = true;
            settingsCTA.classList.add('active-cta');
        }
    }

    toggleInfoDropdown() {
        let infoCTA = this.template.querySelector('.info-cta');
        
        if(this.showInfoDropdown) {
            this.showInfoDropdown = false;
            infoCTA.classList.remove('active-cta');
        } else {
            this.closeMenuDropdowns();
            this.showInfoDropdown = true;
            infoCTA.classList.add('active-cta');
        }
    }

    toggleUpdatesDropdown() {
        let updateCTA = this.template.querySelector('.add-update-cta');
        
        if(this.showUpdateDropdown) {
            this.showUpdateDropdown = false;
            updateCTA.classList.remove('active-update-cta');
        } else {
            this.showUpdateDropdown = true;
            updateCTA.classList.add('active-update-cta');
        }
    }
    
    //::::::Datatable Methods::::::
    refreshDatatable() {
        console.log('Calling refreshdt from parent...')
        this.template.querySelector('c-custom-datatable').refresh();
    }

    //Clears selected records in datatable
    clearSelected() {
        this.template.querySelector('c-custom-datatable').clearSelected();
    }

    //::::::Utility Methods::::::
    //Manages updating this.filter used by datatable
    updateFilter(field, values) {
        if(field === 'Name' || field === 'Email' || field === 'RM_Primary_from_Entity__r.Name') 
            return;
        console.log('In Update Filter field: '+field+' value: '+values);

        //Update status filter string for compact view
        if(field === 'Status' && values !== '') {
            this.selectedStatusFilterList = values;
        } else if(field === 'Status') {
            this.selectedStatusFilterList = 'none';
        }

        //Create new filter object
        let newFilter = {};
        newFilter[field] = values;

        //If no filters are applied, add filter and exit 
        if(this.filters.length === 0) {
            this.filters.push(newFilter);
            console.log('(was empty) this.filters: '+JSON.stringify(this.filters));
            return;
        }
        
        let filtersCopy = [...this.filters];

        //Remove the current filter value, if it exists
        let newFiltersCopy = filtersCopy.filter((filter) => {
            console.log('Updating filter: '+filter.hasOwnProperty(field));
            return !filter.hasOwnProperty(field) ? true : false;
        });

        //Add the new filter if the value is not empty
        if(values !== '') newFiltersCopy.push(newFilter);
        this.filters = [...newFiltersCopy];
        
        //Remove old filter
        // this.filters = filtersCopy.filter((filter) => {
        //     console.log('Updating filter: '+filter.hasOwnProperty(field));
        //     return !filter.hasOwnProperty(field) ? true : false;
        // });

        // if(values !== '') this.filters.push(newFilter);
        console.log('this.filters: '+JSON.stringify(this.filters));
    }

    //Truncates tile body text if longer than 50 chars
    formattedTileValue(value) {
        let truncLength = 50;
        if(value.length < truncLength) return value;

        return (value.slice(0,truncLength) + '...');
    }

    //Given array, returns string of values seperated by comma
    getCSVStatuses(values) {
        let string = '';
        if(values.length === 0) {
            return string;
        }
        //const filterOptions = this.statusFilterValues;
        for(let value of values) {
            string += this.statusValueMap.get(value) + ',';
        }
        //Remove trailing comma
        string = string.substring(0, string.length - 1);
        return string;
    }

    closeMenuDropdowns() {
        let filterCTA = this.template.querySelector('.filter-cta');
        let settingsCTA = this.template.querySelector('.settings-cta');
        let infoCTA = this.template.querySelector('.info-cta');

        if (filterCTA.classList.contains('active-cta')) filterCTA.classList.remove('active-cta');
        if (settingsCTA.classList.contains('active-cta')) settingsCTA.classList.remove('active-cta');
        if (infoCTA.classList.contains('active-cta')) infoCTA.classList.remove('active-cta');

        this.showFilterDropdown = false;
        this.showSettingsDropdown = false;
        this.showInfoDropdown = false;
    }

    anyUpdates() {
        return this.updates.length === 0 ? false : true;
    }

    get anyFilters() {
        // let cleanedFilters = this.filters.filter((filter) => filter.hasOwnProperty('Status') ? false : true);
        // return cleanedFilters.length > 0 || this.likeFilters.length > 0;
        return true;
    }

    //::::::Database Methods::::::
    async handleAttendeeUpdate(event) {
        console.log('Attendee update clicked: '+event.detail.value);
        let title = '';
        let message = '';
        let variant = '';

        if(this.selectedIds.length === 0 || this.updates.length === 0) {
            return;
        }

        this.isLoading = true;
        try {
            //Use batch update method if updating more than 200 records
            if(this.selectedIds.length <= 200) {
                await updateRecords({ids: this.selectedIds, fieldUpdates: this.updates})
                .then(() => {
                    title = 'Success!';
                    message = 'Records updated successfully';
                    variant = 'success';
                    this.updates = [];
                    this.updatedStatusValue = '';
                    this.updatedCompCommentsValue = '';
                    this.selectedIds = [];
                    this.refreshDatatable();
                    this.setPillCounts();
                    this.isLoading = false;
                });
            } else {
                await bulkUpdate({
                    ids: this.selectedIds,
                    updates: this.updates
                })
                .then((jobId) => {
                    this.refreshDatatable();
                    console.log(`Batch Id: ${jobId}`);
                    this.batchJobId = jobId;
                    title = 'Batch update in progress';
                    message = `Batch Job Id: ${jobId}`;
                    variant = 'info'
                    this.updates = [];
                    this.updatedStatusValue = '';
                    this.updatedCompCommentsValue = '';
                    this.selectedIds = [];
                    //this.setBatchStatusInterval();
                    this.isLoading = false;
                });
            }
        } catch (error) {
            title = 'Error: ' + error?.statusText;
            message = 'There was an error when attempting update: '+ error?.body?.message;
            variant = 'error'
            this.isLoading = false;
            console.log(error);
        }

        let toastEvent = new ShowToastEvent({
            title: title,
            message: message,
            variant: variant
        });
        this.dispatchEvent(toastEvent);
    }

    async handleAttendeeDeletion() {
        //console.log('Attendee delete clicked: '+event.detail.value);
        let title = '';
        let message = '';
        let variant = '';

        this.isLoading = true;
        try {
            await deleteRecords({recordIds: this.selectedIds})
            .then(() => {
                title = 'Success!';
                message = 'Records deleted successfully';
                variant = 'success'
                this.updates = [];
                this.updatedStatusValue = '';
                this.selectedIds = [];
                this.refreshDatatable();
                this.setPillCounts();
                this.isLoading = false;
            });
        } catch (error) {
            title = 'Error: ' + error?.statusText;
            message = 'There was an error when attempting update: '+ error?.body?.message;
            variant = 'error'
            this.isLoading = false;
            console.log(error);
        }

        let toastEvent = new ShowToastEvent({
            title: title,
            message: message,
            variant: variant
        });
        this.dispatchEvent(toastEvent);
    }

    //Gets and sets users public groups for pill counts
    async setPublicGroups() {
        console.log('Set pub groups');
        try {
            this.publicGroups = await getUserPublicGroups();
            console.log('Set pub grup: ' + this.publicGroups);
        } catch (e) {
            console.log('Set public groups error: ' + e?.body?.message);
        }
    }

    //::::::( Pill ) Methods::::::
    //Gets and sets pill records count data based on users public groups
    async setPillCounts() {
        //Seperate out the current status filter from other filters
        const pillFilters = this.filters.filter((filter) => filter.hasOwnProperty('Status') ? false : true);
        const activeStatFilter = this.filters.filter((filter) => filter.hasOwnProperty(this.tabField) ? true : false)[0];
        console.log('activeStat: '+JSON.stringify(activeStatFilter));
        //:::
        let serializedStatuses = {};
        for(let status in this.statuses) {
            serializedStatuses[status] = JSON.stringify(this.statuses[status]);
        }

        //:::
        console.log('Pill count -> activeStatuses: '+JSON.stringify(activeStatFilter));
        try {
            console.log('In set pill counts');
            let pillStringData = await getPillCounts({ 
                recordId: this.recordId,
                tabField: this.tabField,
                pgField: this.pgField,
                serializedTabStats: JSON.stringify(this.statuses),
                newStatusObj: JSON.stringify(this.statuses),
                activeTab: this.currentTab,
                activeTabFilter: JSON.stringify(activeStatFilter[this.tabField]),
                filters: pillFilters,
                likeFilters: this.likeFilters,
                publicGroups: [{ 'Assigned_To__c':this.publicGroups }]
            });

            this.pillData = JSON.parse(pillStringData);
            console.log(`Pill Data: ${JSON.stringify(this.pillData)}`);

            //Populate pill data
            this.populatePrimaryPills();
            this.populateSecondaryPills();

            //Set pill visibility
            this.setPrimaryPillVisibility();
            this.setSecondaryPillVisibility();
        } catch(e) {
            console.log('Set pill counts error: ' + e?.body?.message);
        }
    }

    //Populates (PG / non-PG) pills for primary tabs
    populatePrimaryPills() {
        try {
        //Iterate through each primary tab
        for(let tab in this.primaryTabsDataObj) {
            const tabId = this.primaryTabsDataObj[tab].tabId;
            console.log('Populate primary pills tab: '+tab);
            console.log('Populate primary pills tabId: '+tabId);
            let nonPGTotal = 0;
            let pgTotal = 0;
            //Iterate through secondary tabs & tabulate pill data
            for(let index in this.secondaryTabsDataObj) {
                let secondaryTab = this.secondaryTabsDataObj[index];
                //Skip if group name has wrong parent or...
                //if pillData has no data for current tab
                if(secondaryTab.parent != tabId ||
                !this.pillData.hasOwnProperty(`${secondaryTab.tabId}Total`) ||
                !this.pillData.hasOwnProperty(`${secondaryTab.tabId}PG`)) {
                    continue;
                }
                //Add data from each secondary tab
                let tabTotal = this.pillData[`${secondaryTab.tabId}Total`];
                let tabPG = this.pillData[`${secondaryTab.tabId}PG`];
                //Add data to totals
                nonPGTotal += tabTotal - tabPG;
                pgTotal += tabPG;
            }
            //Format and assign totals
            this.primaryTabsDataObj[tab].pillTotalValue = this.formatPillData(nonPGTotal);
            this.primaryTabsDataObj[tab].pillPGValue = this.formatPillData(pgTotal)
        }
        } catch(e) {
            console.log('Populate primary pills error: '+e);
        }
    }

    populateSecondaryPills() {
        //Iterate through each secondary tab
        for(let index in this.secondaryTabsDataObj) {
            let tab =  this.secondaryTabsDataObj[index];
            //Skip tab if pillData has no data for it
            if (!this.pillData.hasOwnProperty(`${tab.tabId}Total`) ||
            !this.pillData.hasOwnProperty(`${tab.tabId}PG`)) {
                continue;
            }
            let total = this.pillData[`${tab.tabId}Total`];
            let pgTotal = this.pillData[`${tab.tabId}PG`];
            //Format & populate tab totals
            tab.pillTotalValue = this.formatPillData(total - pgTotal);
            tab.pillPGValue = this.formatPillData(pgTotal);
        }
    }

    //Formats data for display in pills (ex. "12345" -> "12.34k+")
    formatPillData(pillNum) {
        console.log('raw pill data: '+pillNum+' type: '+typeof pillNum);
        let originalNumString = pillNum.toString();
        let numString = originalNumString;

        if(originalNumString.length > 3)
            numString = numString.slice(0, -3)+ '.' + numString.slice(-3);
        if(originalNumString.length > 6)
            numString = numString.slice(0, -7)+ '.' + numString.slice(-7);
        if(numString.length < 5) {
            return numString;
        }

        let truncatedString = numString.slice(0, 5);

        if(truncatedString.endsWith('0'))
            truncatedString = truncatedString.slice(0, -1);
        if(truncatedString.endsWith('0') || truncatedString.endsWith('.'))
            truncatedString = truncatedString.slice(0, -1);
        if(truncatedString.endsWith('.'))
            truncatedString = truncatedString.slice(0, -1);

        if(originalNumString.length > 6) {
            truncatedString += 'm';
        } else {
            truncatedString += 'k';
        }

        let excludedNums = originalNumString.slice(4, originalNumString.length);
        
        if(parseInt(excludedNums) > 0)
            truncatedString += '+'

        return truncatedString;
    }

    //Sets pill visibility for primary tabs
    setPrimaryPillVisibility() {
        this.primaryTabsDataObj.map((el) => {
            if(el.tabId !== this.currentPrimaryTab && !el.showPills) {
                el.showPills = true;
                console.log('Set '+el.tabId+' to show pills');
            }
            //Don't show pills for current primary tab
            if(el.tabId === this.currentPrimaryTab && el.showPills) {
                el.showPills = false;
                console.log('Set '+el.tabId+' to hide pills');
            }
            el.pillPGValue === '0' ? el.showGroupPill = false : el.showGroupPill = true;
            el.showGroupPill && el.pillTotalValue === '0' ? el.showNonPGPill = false : el.showNonPGPill = true;
        });
    }

    setSecondaryPillVisibility() {
        this.secondaryTabsDataObj.map((el) => {
            el.pillPGValue === '0' ? el.showGroupPill = false : el.showGroupPill = true;
            el.showGroupPill && el.pillTotalValue === '0' ? el.showNonPGPill = false : el.showNonPGPill = true;
        });
    }
}