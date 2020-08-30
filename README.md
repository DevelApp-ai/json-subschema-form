# react-json-subschema-form
Used to create forms from json schema via splitting into subschemas validated individually

## Todo
- Consists of FormLogic component with children of SubFormLogic components. Subform components can either have other SubFormLogic components or RenderObjects as children depending of the JsonSchema provided.
- FormLogic components consists of the following
  - Splitter function that traverses the schema to make a subschema for each subschema identified recursively, created a SubFormLogic object and pass the subschema to the props of the specific SubFormLogic component along with the split data, a validate prop and a an UISchema defining the RenderObjects to be used as child for the specific  SubFormLogic
  - subschemas does not contain the logic that runs across several subschemas as only the parent can validate that. They can contain logic for several children subschemas
  - Splitter function that passes relevant data to SubFormLogic components
  - Contains the original data and full schema
  - Before submit calls all SubFormLogic components to validate their individual data and finally if they all validate make validation of the whole schema on the whole data
- SubFormLogic component consists of the following
  - State if the child RenderObject data has been changed. If changed validation will happen on component.
  - its own data
  - Has its own onChange functions and validates towards the subschema provided
- UISchema responsible for 
  - Defining what RenderObjects to use as children to the SubFormLogic
  - A default UISchema exists and can be overwritten on FormLogic level
- RenderObjects which is normal React components wrapped in HOC or componenets that can render themselves
  - Responsons to props
    - OriginalData: Containing initialization data
    - IntermediateData: Containing the changed data
    - Required: Boolean specifying if the RenderObject is required
    - Error: Specifies the error found in the schema on validation 
    - ChangeData: Function used to change data
