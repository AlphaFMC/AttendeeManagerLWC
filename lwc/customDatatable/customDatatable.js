import { LightningElement, api, wire, track } from 'lwc';
import { refreshApex } from '@salesforce/apex';
import { updateRecord } from "lightning/uiRecordApi";
import getRelatedRecords from '@salesforce/apex/attendeeManagerLWCController.getRelatedRecords';
import { loadStyle } from "lightning/platformResourceLoader";
import { ShowToastEvent } from "lightning/platformShowToastEvent";
import customdatatablecss from '@salesforce/resourceUrl/customdatatablecss';


//:::Rename customRelListDatatable
export default class CustomDatatable extends LightningElement {
    @track data = [];
    @track fieldList = [];
    @track filtersTracker = [];
    andEqFiltersTracker = [];
    andNotEqFiltersTracker = [];
    orEqFiltersTracker = [];
    orNotEqFiltersTracker = [];
    likeFiltersTracker = [];
    selectedRowsTracker = [];
    draftValues = [];
    sortedBy = '';
    sortedByAPIName = '';
    sortDirection = 'asc';
    selectDeselectText = 'Select All';
    selectAllBool = false;
    isMultiplePages = false;
    isRecordSelected = false;

    @track selectedRows = [];
    @track records = [];

    refreshedData = [];

    @api objectName = '';
    @api relatedField = '';
    @api recordId = '';
    // @api columns = [];
    @api paginationOn = false;
    
    _columns = [];
    // Server side pagination variables
    // serverSidePageSize = 0;
    // serverSideOffset = 0;
    // lastRecordId = '';

    defaultPageSize = 50;
    defaultPageNumber = 1;

    pageSize = this.defaultPageSize;
    pageNumber = this.defaultPageNumber;
    pageTotal = 0;
    pageIsChanging = false;
    selectedCount = 0;
    totalCount = 0;

    @api 
    async refresh() {
        try {
            console.log('-> Refreshing datatable...');
            console.log('-> filters: '+JSON.stringify(this.filters));
            console.log('-> filters tracker: '+JSON.stringify(this.filtersTracker));
            this.selectedRows = [];
            await refreshApex(this.refreshedData)
            .then( console.log('-> Refresh dt successfully') )
            .catch(error => console.log('-> Refresh apex custom dt error:'+error)
            );
            this.pageSize = this.defaultPageSize;
            this.pageNumber = this.defaultPageNumber;
            this.selectAllBool = false;
            this.selectDeselectText = 'Select All';
            //this.isMultiplePages = false;
            //this.isRecordSelected = false;

            setTimeout(() => { 
                this.selectedRows = [];
                this.selectedCount = 0;
                this.setRecords();
                this.setButtons();
                this.setDeselectAllButton();
            });
        } catch (error) {
            console.log('customDatatable error: ' + error);
        }
    }

    @wire(getRelatedRecords, { 
        recordId: "$recordId", 
        objectToQuery: "$objectName", 
        fieldsToQuery: "$fieldList", 
        relatedField: "$relatedField",
        filters: "$filters",
        likeFilters: "$likeFilters",
        //limitTo: "$serverSidePageSize",
        //offset: "$serverSideOffset",
        sortedBy: "$sortedByAPIName",
        sortDirection: "$sortDirection",
        //lastRecordId: "$lastRecordId"
    })
    getRecords(response) {
        this.refreshedData = response;
        const { data, error } = response;
        if(data) {
            this.data = data.map((row) => ({
                ...row,
                ...{
                    'RM_Primary_from_Entity__r_Name' : row?.RM_Primary_from_Entity__r?.Name,
                    'Entity_Link' : `/${row?.Entity_Formula__c}`
                }
            }));
            this.setPageTotal();
            this.setRecords();
            this.setButtons();
            console.log('-> getRecords filter: '+JSON.stringify(this.filters));
            console.log('-> getRecords new dt data: '+JSON.stringify(this.data));
            //console.log('datatable page number: -> '+this.pageNumber);
            //console.log('datatable page size: -> '+this.pageSize);`
            this.error = undefined;
        } else if(error) {
            this.error = error;
            console.log(`Custom DT getRecords error: ${JSON.stringify(error)}`);
            this.data = undefined;
        }
    }
    
    //SETTERS & GETTERS
    @api
    set columns(value) {
        console.log('::: DT columns setter value: '+JSON.stringify(value));
        let fieldList = value.reduce(
            (acc, currentObj) => {
                if(currentObj.fieldName === 'Entity_Link') {
                    acc.push('Entity_Formula__c');
                    acc.push('Company_Name__c');
                }
                else if(currentObj.fieldName === 'RM_Primary_from_Entity__r_Name') {
                    acc.push('RM_Primary_from_Entity__r.Name');
                } else {
                    acc.push(currentObj.fieldName);
                }
                return acc;
            },
            []
        );
        this.fieldList = [ ...fieldList ];
        console.log('Field list: '+JSON.stringify(this.fieldList));
        this._columns = value;
    }
    get columns() {
        return this._columns;
    }

    @api
    set filters(value) {
        this.filtersTracker = value;
    }
    get filters() {
        try {
            return this.filtersTracker;
        } catch (e) {
            return 'Error in filters';
        }
    }

    @api
    set likeFilters(value) {
        let parsedValue = JSON.parse(JSON.stringify(value));
        console.log('In child dt setting like filter: '+JSON.stringify(parsedValue));
        this.likeFiltersTracker = [...parsedValue];
    }
    get likeFilters() {
        try {
            return this.likeFiltersTracker;
        } catch (e) {
            return 'Error in likeFilters';
        }
    }

    get anySelected() {
        return this.selectedCount > 0 ? true:false;
    }

    //Lifecycle hooks
    connectedCallback() {
        console.log('In custom datatable');
        // this.setFieldList();
        try {
            this.selectedRows = [];
            loadStyle(this, customdatatablecss);
        } catch(e) {
            console.error('Custom datatable: Error loading css stylesheet -> '+e);
        }
    }

    renderedCallback() {
        const renEvent = new CustomEvent('rendered', {});
        console.log('-> dt rendered callback');
        this.dispatchEvent(renEvent);
    }

    //Set array of field names for query
    setFieldList() {
        let fieldList = this.columns.reduce(
            (acc, currentObj) => {
                if(currentObj.fieldName === 'Entity_Link') {
                    acc.push('Entity_Formula__c');
                    acc.push('Company_Name__c');
                }
                else if(currentObj.fieldName === 'RM_Primary_from_Entity__r_Name') {
                    acc.push('RM_Primary_from_Entity__r.Name');
                } else {
                    acc.push(currentObj.fieldName);
                }
                return acc;
            },
            []
        );
        this.fieldList.push(...fieldList);
        console.log('Field list: '+JSON.stringify(this.fieldList));
    }

    //Set records to be displayed in datatable
    setRecords() {
        let from = this.pageSize * (this.pageNumber - 1);
        let to = this.pageSize * this.pageNumber;
        this.records = [...this.data.slice(from, to)];
    }

    setPageTotal() {
        const totalRecords = this.data.length;
        this.totalCount = totalRecords;
        let pagesTracker = 1;
        if(totalRecords > this.pageSize) {
            pagesTracker = (totalRecords - (totalRecords % this.pageSize))/this.pageSize;
            if(totalRecords % this.pageSize > 0) {
                pagesTracker += 1;
            }
        }
        this.pageTotal = pagesTracker;
        //this.setSelectAllButton();
        if(this.pageNumber > this.pageTotal) {
            this.pageNumber = this.pageTotal;
            //this.setRecords();
        }
    }

    //Activates or deactivates next/previous buttons
    setButtons() {
        if(this.pageNumber <= 1 && !this.refs.previous.classList.contains('inactive')) {
            this.refs.previous.classList.add('inactive');
        }
        if(this.pageNumber >= this.pageTotal && !this.refs.next.classList.contains('inactive')) {
            this.refs.next.classList.add('inactive');
        }
        if(this.pageNumber > 1 && this.refs.previous.classList.contains('inactive')) {
            this.refs.previous.classList.remove('inactive');
        }
        if(this.pageNumber < this.pageTotal && this.refs.next.classList.contains('inactive')) {
            this.refs.next.classList.remove('inactive');
        }
    }

    handleSort(event) {
        console.log(`Sort field: ${event.detail.fieldName} & direction: ${event.detail.sortDirection}`);
        console.log(`Raw sort event data: ${JSON.stringify(event)}`);
        //Some column fieldNames dont match a field api name
        if(event.detail.fieldName === 'RM_Primary_from_Entity__r_Name') {
            this.sortedByAPIName = 'RM_Primary_from_Entity__r.Name';
        } else if(event.detail.fieldName === 'Entity_Link') {
            this.sortedByAPIName = 'Company_Name__c';
        } else {
            this.sortedByAPIName = event.detail.fieldName;
        }
        this.sortedBy = event.detail.fieldName;
        this.sortDirection = event.detail.sortDirection;
    }

    //When record with editable field is saved...
    async handleSave(event) {
        console.log(`Editable field saved: ${JSON.stringify(event.detail.draftValues)}`);
        const records = event.detail.draftValues.slice().map((draftValue) => {
            const fields = Object.assign({}, draftValue);
            return { fields };
        });
        //Clears Cancel/Save footer
        this.draftValues = [];
        //Notify parent that dt is loading
        this.dispatchEvent(new CustomEvent('loading', event));
        try {
            const recordUpdatePromises = records.map((record) => updateRecord(record));
            await Promise.all(recordUpdatePromises);
            this.dispatchEvent(
                new ShowToastEvent({
                    title: "Success",
                    message: "Campaign Member comments updated",
                    variant: "success"
                })
            );
            this.refresh()
            .then(() => {
                this.dispatchEvent(new CustomEvent('loaddone'));
            });
        } catch(e) {
            this.dispatchEvent(
                new ShowToastEvent({
                    title: "Error",
                    message: "Something went wrong with Campaign Member updates",
                    variant: "error"
                })
            );
            this.dispatchEvent(new CustomEvent('loaddone'));
            console.log(`Handle save error: ${e}`);
        }
    }

    handleJumpToPage(event) {
        try {
            const newPage = event.target?.value;
            console.log(`Jumping to page ${newPage}...`);
            if(newPage > 0 && newPage <= this.pageTotal) {
                this.pageNumber = newPage;
                this.setRecords();
                this.setButtons();
                this.selectedRows = [...this.selectedRows];
            }
        } catch(e) {
            console.error(`jump to page error: ${e}`);
        }
    }

    handlePreviousPage() {
        let newNumber = Number(this.pageNumber);
        if(newNumber === NaN || this.refs.previous.classList.contains('inactive')) {
            return;
        }
        if(newNumber > 1) newNumber -= 1;
        this.pageNumber = newNumber;
        this.setRecords();
        this.setButtons();
        this.selectedRows = [...this.selectedRows];
    }

    handleNextPage() {
        let newNumber = Number(this.pageNumber);
        if(newNumber === NaN || this.refs.next.classList.contains('inactive')) {
            return;
        }
        if(newNumber < this.pageTotal) newNumber += 1;
        this.pageNumber = newNumber;
        this.setRecords();
        this.setButtons();
        this.selectedRows = [...this.selectedRows];
    }

    handleRowSelection(event) {
        console.log(`-> entering dt row selection\nselected rows config action: ${event.detail.config.action}`);
        //Prevents selectedRows from resetting on page change
        if (event.detail.config.action !== 'selectAllRows' &&
            event.detail.config.action !== 'deselectAllRows' &&
            event.detail.config.action !== 'rowSelect' &&
            event.detail.config.action !== 'rowDeselect') {
            return;
        }
        try {
            let oldSelectedRows = [];
            let newSelectedRows = [];
            let currentIds = this.records.map((i) => i.Id);

            this.selectedRows.forEach((i) => {
                if (!currentIds.includes(i)) oldSelectedRows.push(i);
            });
            //console.log('-> NEW selected rows: '+JSON.stringify(event.detail.selectedRows));
            newSelectedRows = event.detail.selectedRows.map((row) => row.Id);
            this.selectedRows = [...oldSelectedRows, ...newSelectedRows];
            console.log('-> Dispatching selectedRows: '+JSON.stringify(this.selectedRows));
            // let rowSelectionEvent = new CustomEvent('rowselection', {
            //     detail: this.selectedRows
            // });
            this.selectedCount = this.selectedRows.length;
            //this.setDeselectAllButton();
            // this.dispatchEvent(rowSelectionEvent);
            this.dispatchSelectedRowsEvent();
        } catch (e) {
            console.log('Error in handle row selection: '+e);
        }
    }

    // setSelectAllButton() {
    //     this.isMultiplePages = this.pageTotal > 1 ? true:false;
    //     this.selectAllText = `Select all ${this.totalCount} records`;
    // }

    // setDeselectAllButton() {
    //     if(this.selectedCount === 0) {
    //         this.isRecordSelected = false;
    //         this.selectDeselectText = 'Select All';
    //         this.selectAllBool = false;
    //     } else {
    //         this.isRecordSelected = true;
    //     }
    //     this.deselectAllText = `Deselect ${this.selectedCount} ${this.selectedCount>1?'records':'record'}`;
    // }

    // handleSelectAll() {
    //     let allIdsMap = [];
    //     this.data.map((i) => {
    //         allIdsMap.push(i.Id);
    //     });
    //     this.selectedRows = [...allIdsMap];
    //     this.selectedCount = this.selectedRows.length;
    //     this.dispatchSelectedRowsEvent();
    // }

    // handleDeselectAll() {
    //     this.selectedRows = [];
    //     this.selectedCount = this.selectedRows.length;
    //     this.setDeselectAllButton();
    //     this.dispatchSelectedRowsEvent();
    // }

    handleSelectDeselectAll() {
        console.log('Toggling select/deselect all');
        if(this.selectAllBool) {
            this.selectedRows = [];
            this.selectedCount = this.selectedRows.length;
            this.selectDeselectText = 'Select All';
            this.selectAllBool = false;
            this.dispatchSelectedRowsEvent();
        } else {
            let allIdsMap = [];
            this.data.map((i) => {
                allIdsMap.push(i.Id);
            });
            this.selectedRows = [...allIdsMap];
            this.selectedCount = this.selectedRows.length;
            this.selectDeselectText = 'Deselect All';
            this.selectAllBool = true;
            this.dispatchSelectedRowsEvent();
        }
        //console.log(JSON.stringify(event));
    }

    dispatchSelectedRowsEvent() {
        let rowSelectionEvent = new CustomEvent('rowselection', {
            detail: this.selectedRows
        });
        this.dispatchEvent(rowSelectionEvent);
    }

    handleDelete() {
        let deleteEvent = new CustomEvent('delete', {});
        this.dispatchEvent(deleteEvent);
    }
}