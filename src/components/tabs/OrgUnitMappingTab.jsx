import React, { useState, useEffect } from 'react';
import { MapPin, Plus, X, AlertCircle, Database, Loader, RefreshCw, Trash2 } from 'lucide-react';
import { useDataQuery } from '@dhis2/app-runtime';
import odkService from '../../services/odkService.js';

const ORG_UNITS_QUERY = {
    orgUnits: {
        resource: 'organisationUnits',
        params: {
            fields: ['id', 'displayName', 'code'],
            paging: 'false',
        },
    },
};

const OrgUnitMappingTab = ({ orgUnitMapping, selectedForm, updateConfiguration, saveStatus }) => {
    const [facilityCodeField, setFacilityCodeField] = useState(orgUnitMapping?.facilityCodeField || '');
    const [mappings, setMappings] = useState(orgUnitMapping?.mappings || []);
    const [formFields, setFormFields] = useState([]);
    const [submissionOptions, setSubmissionOptions] = useState([]);
    const [loadingForms, setLoadingForms] = useState(false);

    const { loading: loadingOUs, error: ouError, data: ouData } = useDataQuery(ORG_UNITS_QUERY);

    useEffect(() => {
        if (selectedForm?.id) {
            loadFormFields();
        }
    }, [selectedForm]);

    useEffect(() => {
        if (selectedForm?.id && facilityCodeField) {
            loadSubmissionOptions();
        }
    }, [selectedForm, facilityCodeField]);

    const loadFormFields = async () => {
        setLoadingForms(true);
        try {
            const schema = await odkService.getFormSchema(selectedForm.id);
            if (schema && schema.questions) {
                setFormFields(schema.questions);
            } else {
                const fields = Array.isArray(schema) ? schema : [];
                setFormFields(fields.map(f => ({
                    id: f.name || f.path || f.id,
                    label: f.label || f.name || f.path || f.id
                })));
            }
        } catch (err) {
            console.error('Error loading form fields for org mapping:', err);
            setFormFields([]);
        } finally {
            setLoadingForms(false);
        }
    };

    const loadSubmissionOptions = async () => {
        try {
            const submissions = await odkService.getSubmissions(1, selectedForm.id);
            if (Array.isArray(submissions)) {
                const uniqueValues = [...new Set(submissions.map(s => s[facilityCodeField]))]
                    .filter(v => v !== undefined && v !== null && v !== '')
                    .sort();

                setSubmissionOptions(uniqueValues.map(v => ({ value: v, label: v })));
            }
        } catch (err) {
            console.error('Error loading submission options for dropdown:', err);
            setSubmissionOptions([]);
        }
    };

    const handleFacilityCodeFieldChange = (e) => {
        const value = e.target.value;
        setFacilityCodeField(value);
        updateConfiguration({ facilityCodeField: value, mappings: mappings });
    };

    const addMapping = () => {
        const newMapping = { id: Date.now(), odkValue: '', dhis2OrgUnit: '' };
        const updatedMappings = [...mappings, newMapping];
        setMappings(updatedMappings);
        updateConfiguration({ facilityCodeField: facilityCodeField, mappings: updatedMappings });
    };

    const removeMapping = (id) => {
        const updatedMappings = mappings.filter(m => m.id !== id);
        setMappings(updatedMappings);
        updateConfiguration({ facilityCodeField: facilityCodeField, mappings: updatedMappings });
    };

    const updateMapping = (id, field, value) => {
        const updatedMappings = mappings.map(m =>
            m.id === id ? { ...m, [field]: value } : m
        );
        setMappings(updatedMappings);
        updateConfiguration({ facilityCodeField: facilityCodeField, mappings: updatedMappings });
    };

    const normalize = (str) => {
        if (!str) return '';
        return str.toString().toLowerCase().trim().replace(/[_-]/g, ' ').replace(/\s+/g, ' ');
    };

    const autoMap = () => {
        const newMappings = [...mappings];
        const orgUnits = ouData?.orgUnits?.organisationUnits || [];

        fieldOptions.forEach(opt => {
            // Check if already mapped
            if (newMappings.some(m => normalize(m.odkValue) === normalize(opt.value))) return;

            const normalizedOdk = normalize(opt.label);
            const match = orgUnits.find(ou =>
                normalize(ou.displayName) === normalizedOdk ||
                normalize(ou.code) === normalizedOdk ||
                normalize(ou.displayName).includes(normalizedOdk) ||
                normalizedOdk.includes(normalize(ou.displayName))
            );

            if (match) {
                newMappings.push({
                    id: Date.now() + Math.random(),
                    odkValue: opt.value,
                    dhis2OrgUnit: match.id
                });
            }
        });

        setMappings(newMappings);
        updateConfiguration({ facilityCodeField: facilityCodeField, mappings: newMappings });
    };

    const clearMappings = () => {
        if (window.confirm('Are you sure you want to clear all mappings?')) {
            setMappings([]);
            updateConfiguration({ facilityCodeField: facilityCodeField, mappings: [] });
        }
    };

    if (!selectedForm) {
        return (
            <div className="tab-content">
                <div className="tab-title">
                    <MapPin size={28} />
                    <span>4. Organization Unit Mapping</span>
                </div>
                <div className="alert alert-warning">
                    <AlertCircle size={18} />
                    <span>Select a source form in the "Data Set & Form" tab to configure organization unit mapping.</span>
                </div>
            </div>
        );
    }

    const orgUnitsList = ouData?.orgUnits?.organisationUnits || [];
    const selectedField = formFields.find(f => f.id === facilityCodeField);
    const schemaOptions = selectedField?.options || [];

    // Combine schema options and actual values found in submissions
    // Use a Map to deduplicate by 'value'
    const combinedOptionsMap = new Map();
    schemaOptions.forEach(opt => combinedOptionsMap.set(opt.value, opt));
    submissionOptions.forEach(opt => {
        if (!combinedOptionsMap.has(opt.value)) {
            combinedOptionsMap.set(opt.value, opt);
        }
    });

    const fieldOptions = Array.from(combinedOptionsMap.values()).sort((a, b) => a.label.localeCompare(b.label));

    return (
        <div className="tab-content">
            <div className="tab-title" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <MapPin size={28} />
                    <span>4. Organization Unit Mapping</span>
                </div>
                <div style={{ fontSize: '0.85rem', color: '#6b7280' }}>
                    {saveStatus === 'saving' && 'Saving...'}
                    {saveStatus === 'dirty' && 'Unsaved changes'}
                    {saveStatus === 'saved' && 'Saved'}
                    {saveStatus === 'error' && 'Save error'}
                </div>
            </div>
            <p className="tab-description">
                Map facility identifiers from your form to DHIS2 Organization Units.
            </p>

            {(loadingOUs || loadingForms) && (
                <div className="loading" style={{ margin: '1rem 0' }}>
                    <Loader size={24} className="spinner" />
                    <span style={{ marginLeft: '12px' }}>Loading organization units and form fields...</span>
                </div>
            )}

            {ouError && (
                <div className="alert alert-error">
                    <AlertCircle size={18} />
                    <span>Could not retrieve organization units: {ouError.message}</span>
                </div>
            )}

            <div className="form-section">
                <div className="info-box" style={{ background: '#fef3c7', border: '1px solid #fcd34d' }}>
                    <div className="info-box-icon">
                        <Database size={20} />
                    </div>
                    <div className="info-box-content">
                        <strong>Form Field for Facility Code:</strong>
                    </div>
                </div>

                <div className="input-group">
                    <select
                        className="select-field"
                        value={facilityCodeField}
                        onChange={handleFacilityCodeFieldChange}
                        style={{ marginTop: '0.8rem' }}
                    >
                        <option value="">Select source field...</option>
                        {formFields.map(field => (
                            <option key={field.id} value={field.id}>{field.label}</option>
                        ))}
                    </select>
                </div>
            </div>

            <div className="form-section" style={{ marginTop: '2.5rem' }}>
                <div className="section-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Database size={18} />
                    <span>Facility Code Lookup Table</span>
                </div>

                {mappings.length === 0 ? (
                    <div className="alert alert-info">
                        <AlertCircle size={16} />
                        <span>No mappings configured yet. Click "Add Mapping" to define how facility codes translate to DHIS2 UIDs.</span>
                    </div>
                ) : (
                    <div className="mapping-table-container">
                        <table className="mapping-table">
                            <thead>
                                <tr>
                                    <th>Form Value</th>
                                    <th>DHIS2 Org Unit</th>
                                    <th style={{ width: '50px' }}></th>
                                </tr>
                            </thead>
                            <tbody>
                                {mappings.map(mapping => (
                                    <tr key={mapping.id}>
                                        <td>
                                            {fieldOptions.length > 0 ? (
                                                <select
                                                    className="select-field"
                                                    value={mapping.odkValue}
                                                    onChange={(e) => updateMapping(mapping.id, 'odkValue', e.target.value)}
                                                >
                                                    <option value="">Select source value...</option>
                                                    {fieldOptions.map(opt => (
                                                        <option key={opt.value} value={opt.value}>
                                                            {opt.label} ({opt.value})
                                                        </option>
                                                    ))}
                                                </select>
                                            ) : (
                                                <input
                                                    type="text"
                                                    className="input-field"
                                                    placeholder="e.g., SITE-001"
                                                    value={mapping.odkValue}
                                                    onChange={(e) => updateMapping(mapping.id, 'odkValue', e.target.value)}
                                                />
                                            )}
                                        </td>
                                        <td>
                                            <select
                                                className="select-field"
                                                value={mapping.dhis2OrgUnit}
                                                onChange={(e) => updateMapping(mapping.id, 'dhis2OrgUnit', e.target.value)}
                                            >
                                                <option value="">Select organization unit...</option>
                                                {orgUnitsList.map(ou => (
                                                    <option key={ou.id} value={ou.id}>
                                                        {ou.displayName} ({ou.code || 'No Code'})
                                                    </option>
                                                ))}
                                            </select>
                                        </td>
                                        <td>
                                            <button className="remove-btn" onClick={() => removeMapping(mapping.id)}>
                                                <X size={16} />
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}

                <div style={{ display: 'flex', gap: '1rem', marginTop: '1.2rem' }}>
                    <button className="add-mapping-btn" onClick={addMapping}>
                        <Plus size={18} />
                        <span>Add Mapping Row</span>
                    </button>

                    <button
                        className="btn btn-secondary"
                        onClick={autoMap}
                        disabled={fieldOptions.length === 0}
                        style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
                        title="Automatically match ODK facilities to DHIS2 Org Units by name"
                    >
                        <RefreshCw size={18} />
                        <span>Auto-Map by Name</span>
                    </button>

                    <button
                        className="btn btn-danger"
                        onClick={clearMappings}
                        disabled={mappings.length === 0}
                        style={{ display: 'flex', alignItems: 'center', gap: '8px', marginLeft: 'auto', backgroundColor: '#fee2e2', color: '#dc2626', border: '1px solid #fecaca' }}
                    >
                        <Trash2 size={18} />
                        <span>Clear All</span>
                    </button>
                </div>
            </div>
        </div>
    );
};

export default OrgUnitMappingTab;
