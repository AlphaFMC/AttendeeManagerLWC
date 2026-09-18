# Attendee Manager

## Overview

`Attendee Manager` is a Salesforce Lightning Web Component that allows for easy management of Campaign Members across business teams.

The component is intended for use by any business team members and should be placed on the Campaign record page as a quick action.

### Key Features

- Configurable tab structure for team relevant Campaign Member viewing
- Configurable filtering (which fields, text search vs multiselect)
- Configurable list view
- Configurable recommended statuses
- Bulk updating of campaign member fields
- Graphical pill count of assigned campaign members

---

## Business Use Case

Standard Salesforce:
> The Campaign Member management process is severely lacking. All Campaign Members are in the same view, as well as every available Status value. If multiple teams are managing the evolution of these Campaing Members, the process can be confusing and there are limits to how many can be updated at once. 

The Attendee Manager:
> A tab structure can be easily configured within the custom metadata that allows for seperate teams to view which Campaign Members and which Status update values are relevant for them, as well as allow them to update as many at once as they need

---

## Architecture

### Initialization & Data Loading
### Initialization and Data Loading

The component initializes its configuration, filters, user context, and record
counts when it is inserted into the DOM. Initialization is coordinated by the
`connectedCallback()` lifecycle hook.

#### Initialization Sequence

During startup, the component performs the following operations:

1. Clears any previously selected datatable rows.
2. Loads the CSS static resource.
3. Retrieves the primary and secondary tab configuration data.
4. Builds the primary and secondary tab objects and populates their respective arrays (this.primaryTabsDataObj, this.secondaryTabsDataObj)
5. Sorts the array objects by order configuration value
6. Retrieves the field data
7. Builds the field objects and populates the this.fields array
8. Sorts field objects by column position value
9. Populates the filter-pill object from the filterable fields
10. Populates the text search ui input fields
12. Retrieves picklist values for fields configured as multiselect filters
13. Retrieves the public groups associated with the current user
14. Determines the default primary and secondary tabs
15. Applies the status filter associated with the active tab
16. Retrieves and displays record counts for the configured tabs

### Filtering & Display

The Attendee Manager allows filtering through the filter dropdown. The fields that are shown are configurable through the `Attendee_Manager_Field__mdt` metadata. Each record has a 

### Updates and Refresh
---
## Dependencies

### Fields

### Static resources

### Custom Metadata
---

## Metadata Configuration

### Attendee Manager Fields - `Attendee_Manager_Field__mdt`
| Label | Function |
|---|---|
| Active | Flags if field is active - only active tabs are displayed |
| API Name | API Name of field for datatable query |
| Column | Flags if field should be a datatable column |
| Column Position | Integer between 0-99 (0 being first 99 last) to determine column position. If no position is given, defaults to 100|
| Filterable | Flags if field should be included in filter dropdown |
| Filter Type | Picklist, `Text Search` allows for searching by text string, `Multiselect` allows for multiple picklist values to be selected for filtering |
| Label API Name | Used for query if label for displayed value is different field|
| Short Label | Used as shorter field name in filter dropdown |
| Sortable | Flags if field should be sortable in datatable |
| Type | Picklist used for handling field columns in datatable. Values: `Text` `Email` `URL` |

#### Validation Rules
- Filter type is required for fields with `Filterable__c` = true
---
### Attendee Manager Tabs - `Attendee_Manager_Tabs__mdt`
| Label | Function |
|---|---|
| Default Tab | Flags if tab should be default landing tab |
| Ordering Position | Integer between 0-99 (0 being first 99 last) to determine column position. If no position is given, defaults to 100 |
| Parent Tab Id | If tab is a sub-tab, the parent tab it will live under |
| Rank | Picklist which defines tab as a parent (`Primary`) tab or a child (`Secondary`)|
| Recommended Statuses | Used for recommended status picklist in update section |
| Status Values | Used for determining which statuses to include in current tab datatable view |
| Title | UI displayed title of tab |

#### Validation Rules
- Primary tabs cannot have parent tab Id
- Primary tabs cannot have recommended statuses
- Primary tabs cannot have Status filter values
- Secondary tabs require Parent Tab Id
- Secondary tabs require at least one Recommended Status
- Secondary tabs require Status filter values

### Example
---

## Setup
---

## File Structure

```text
force-app/
└── main/
    └── default/
        ├── aura/
        │   └── AttendeeManager/
        │       ├── AttendeeManager.auradoc
        │       ├── AttendeeManager.cmp
        │       ├── AttendeeManager.cmp-meta.xml
        │       ├── AttendeeManager.css
        │       ├── AttendeeManager.design
        │       ├── AttendeeManager.svg
        │       ├── AttendeeManagerController.js
        │       ├── AttendeeManagerHelper.js
        │       └── attendeeManagerRenderer.js
        ├── lwc/
        │   └── attendeeManagerLWC/
        │   │   ├── attendeeManagerLWC.html
        │   │   ├── attendeeManagerLWC.js
        │   │   ├── attendeeManagerLWC.js-meta.xml
        │   │   ├── attendeeManagerLWC.css
        │   │   └── attendeeManager.css (static resource)
        │   │
        │   └── customDatatable/
        │       ├── customDatatable.html
        │       ├── customDatatable.js
        │       ├── customDatatable.js-meta.xml
        │       ├── customDatatable.css
        │       └── customDatatable.css (static resource)
        └── classes/
            ├── attendeeManagerLWCController.cls
            └── attendeeManagerLWCController.cls-meta.xml
```


## Future Enhancements

- Ability to add new Campaign Members
- Defaulting tab based on Public Group
- Ability to configure which fields can be updated
- Make Public Group pills clickable (adds public group filter)
- Populate info dropdown (user's public groups, assigned to metrics, etc)

## Known Limitations
- Currently, Status field must be used for tab bucketing
- 