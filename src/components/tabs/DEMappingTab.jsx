import React, { useState, useEffect } from 'react';
import { GitBranch, Plus, X, AlertCircle, Loader, ChevronDown, ChevronRight, BarChart2, Trash2, Check } from 'lucide-react';
import odkService from '../../services/odkService.js';
import dhis2Service from '../../services/dhis2Service.js';
import { RefreshCw, Zap } from 'lucide-react';

const DEMappingTab = ({ deMapping, selectedDataSet, selectedProgram, selectedForm, updateConfiguration, saveStatus }) => {
    // Basic safety checks for props
    const mappingsList = deMapping?.mappings || [];
    const [mappings, setMappings] = useState(mappingsList);
    const [dataElements, setDataElements] = useState([]);
    const [formFields, setFormFields] = useState([]);
    const [loading, setLoading] = useState(false);
    const [loadingMetadata, setLoadingMetadata] = useState({}); // { [deId]: true }
    const [error, setError] = useState(null);
    const [expandedMappings, setExpandedMappings] = useState({});
    const [activeOptionMapping, setActiveOptionMapping] = useState({}); // { mappingId: { dhis2Code: '', odkValue: '' } }
    const [statusMessage, setStatusMessage] = useState({ text: '', type: '' }); // { text: '', type: 'success' | 'info' | 'error' }

    const toggleExpand = (id) => {
        setExpandedMappings(prev => ({
            ...prev,
            [id]: !prev[id]
        }));
    };

    useEffect(() => {
        loadDataElements();
    }, [selectedDataSet, selectedProgram]);

    useEffect(() => {
        if (selectedForm?.id) {
            loadFormFields();
        }
    }, [selectedForm]);

    // Automatically fetch missing metadata for mapped elements
    useEffect(() => {
        const fetchMissingMetadata = async () => {
            const missingIds = mappings
                .map(m => m.dhis2Element)
                .filter(id => id && !dataElements.find(de => de.id === id)?.optionSet?.options);

            if (missingIds.length > 0) {
                setLoadingMetadata(prev => {
                    const next = { ...prev };
                    missingIds.forEach(id => next[id] = true);
                    return next;
                });
                try {
                    const fullElements = await dhis2Service.getDataElements(missingIds);
                    if (fullElements.length > 0) {
                        setDataElements(prev => {
                            const newElements = [...prev];
                            fullElements.forEach(fullDE => {
                                const index = newElements.findIndex(de => de.id === fullDE.id);
                                if (index !== -1) {
                                    newElements[index] = fullDE;
                                } else {
                                    newElements.push(fullDE);
                                }
                            });
                            return newElements;
                        });
                    }
                } catch (e) {
                    console.warn(`Failed to batch-fetch metadata:`, e);
                } finally {
                    setLoadingMetadata(prev => {
                        const next = { ...prev };
                        missingIds.forEach(id => delete next[id]);
                        return next;
                    });
                }
            }
        };

        fetchMissingMetadata();
    }, [mappings, dataElements.length]); // Track dataElements.length to avoid infinite loops but allow updates

    const loadDataElements = () => {
        try {
            let elements = [];
            if (selectedDataSet) {
                elements = selectedDataSet.dataSetElements?.map(dse => dse?.dataElement).filter(Boolean) || [];
            } else if (selectedProgram) {
                selectedProgram.programStages?.forEach(stage => {
                    stage.programStageDataElements?.forEach(psde => {
                        if (psde?.dataElement) elements.push(psde.dataElement);
                    });
                });
            }
            // Deduplicate elements by ID
            const uniqueElements = Array.from(new Map(elements.map(de => [de.id, de])).values());
            setDataElements(uniqueElements);
        } catch (e) {
            console.error('Data Element extraction failed:', e);
            setDataElements([]);
        }
    };

    const loadFormFields = async () => {
        setLoading(true);
        setError(null);
        try {
            const schema = await odkService.getFormSchema(selectedForm.id);
            if (schema && schema.questions) {
                setFormFields(schema.questions);
            } else {
                const fields = Array.isArray(schema) ? schema : [];
                setFormFields(fields.map(f => ({
                    id: f.name || f.path || f.id,
                    label: f.label || f.name || f.path || f.id,
                    type: f.type || 'text'
                })));
            }
        } catch (err) {
            console.error('Error loading form fields:', err);
            setError('Could not retrieve form fields from the source server. Confirm connection and form status.');
        } finally {
            setLoading(false);
        }
    };

    const addMapping = () => {
        const newMapping = {
            id: Date.now(),
            dhis2Element: '',
            odkField: ''
        };
        const updatedMappings = [...mappings, newMapping];
        setMappings(updatedMappings);
        updateConfiguration({ mappings: updatedMappings });
    };

    const removeMapping = (id) => {
        const updatedMappings = mappings.filter(m => m.id !== id);
        setMappings(updatedMappings);
        updateConfiguration({ mappings: updatedMappings });
    };

    const updateMapping = (id, field, value) => {
        const updatedMappings = mappings.map(m => {
            if (m.id === id) {
                const updated = { ...m, [field]: value };
                // If changing DHIS2 element or ODK field, reset option mappings
                if (field === 'dhis2Element' || field === 'odkField') {
                    updated.optionMappings = {};
                    // Reset active selection for this mapping
                    setActiveOptionMapping(prev => ({ ...prev, [id]: { dhis2Code: '', odkValue: '' } }));
                }
                return updated;
            }
            return m;
        });
        setMappings(updatedMappings);
        updateConfiguration({ mappings: updatedMappings });
    };

    const addOptionPair = (mappingId) => {
        const active = activeOptionMapping[mappingId];
        if (!active?.dhis2Code || !active?.odkValue) return;

        const updatedMappings = mappings.map(m => {
            if (m.id === mappingId) {
                return {
                    ...m,
                    optionMappings: {
                        ...(m.optionMappings || {}),
                        [active.dhis2Code]: active.odkValue
                    }
                };
            }
            return m;
        });

        setMappings(updatedMappings);
        updateConfiguration({ mappings: updatedMappings });

        // Reset active selection
        setActiveOptionMapping(prev => ({
            ...prev,
            [mappingId]: { dhis2Code: '', odkValue: '' }
        }));
    };

    const removeOptionPair = (mappingId, dhis2Code) => {
        const updatedMappings = mappings.map(m => {
            if (m.id === mappingId) {
                const newOptionMappings = { ...(m.optionMappings || {}) };
                delete newOptionMappings[dhis2Code];
                return { ...m, optionMappings: newOptionMappings };
            }
            return m;
        });
        setMappings(updatedMappings);
        updateConfiguration({ mappings: updatedMappings });
    };

    const updateOptionMapping = (mappingId, optionCode, odkValue) => {
        const updatedMappings = mappings.map(m => {
            if (m.id === mappingId) {
                return {
                    ...m,
                    optionMappings: {
                        ...(m.optionMappings || {}),
                        [optionCode]: odkValue
                    }
                };
            }
            return m;
        });
        setMappings(updatedMappings);
        updateConfiguration({ mappings: updatedMappings });
    };

    const autoMapOptions = (mappingId) => {
        const mapping = mappings.find(m => m.id === mappingId);
        const selectedDE = dataElements.find(de => de.id === mapping.dhis2Element);
        const odkField = formFields.find(f => f.id === mapping.odkField);

        if (!selectedDE?.optionSet?.options || !odkField?.options) return;

        const newOptionMappings = { ...(mapping.optionMappings || {}) };
        let count = 0;

        selectedDE.optionSet.options.forEach(dhis2Opt => {
            // Try to find a matching ODK choice by label or value
            const match = odkField.options.find(odkOpt =>
                odkOpt.label.toLowerCase() === dhis2Opt.displayName.toLowerCase() ||
                odkOpt.value.toLowerCase() === dhis2Opt.code.toLowerCase() ||
                odkOpt.label.toLowerCase() === dhis2Opt.code.toLowerCase()
            );

            if (match) {
                newOptionMappings[dhis2Opt.code] = match.value;
                count++;
            }
        });

        if (count > 0) {
            const updatedMappings = mappings.map(m =>
                m.id === mappingId ? { ...m, optionMappings: newOptionMappings } : m
            );
            setMappings(updatedMappings);
            updateConfiguration({ mappings: updatedMappings });
            setStatusMessage({ text: `Auto-mapped ${count} options!`, type: 'success' });
        } else {
            setStatusMessage({ text: "No matching options found automatically.", type: 'info' });
        }
        setTimeout(() => setStatusMessage({ text: '', type: '' }), 3000);
    };

    const refreshMetadata = async (mappingId) => {
        const mapping = mappings.find(m => m.id === mappingId);
        if (!mapping?.dhis2Element) return;

        try {
            const fullDE = await dhis2Service.getDataElement(mapping.dhis2Element);
            if (fullDE) {
                setDataElements(prev => prev.map(de => de.id === fullDE.id ? fullDE : de));
                alert(`Metadata refreshed for ${fullDE.displayName}. Option Set: ${fullDE.optionSet?.displayName || 'None'}`);
            }
        } catch (e) {
            alert("Failed to refresh metadata. Check console for details.");
        }
    };

    if ((!selectedDataSet && !selectedProgram) || !selectedForm) {
        return (
            <div className="tab-content">
                <div className="tab-title">
                    <GitBranch size={28} />
                    <span>3. DE Mapping</span>
                </div>
                <div className="alert alert-warning">
                    <AlertCircle size={18} />
                    <span>Select a destination DHIS2 entity and a source form in the previous tab to enable mapping.</span>
                </div>
            </div>
        );
    }

    return (
        <div className="tab-content">
            <div className="tab-title" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <GitBranch size={28} />
                            <span>3. Data Element Mapping</span>
                        </div>
                        <div style={{ fontSize: '0.85rem', color: '#6b7280' }}>
                            {saveStatus === 'saving' && 'Saving...'}
                            {saveStatus === 'dirty' && 'Unsaved changes'}
                            {saveStatus === 'saved' && 'Saved'}
                            {saveStatus === 'error' && 'Save error'}
                        </div>
                    </div>
            <p className="tab-description">
                Map fields from <strong>{selectedForm.name}</strong> to the corresponding elements in DHIS2.
            </p>

            {statusMessage.text && (
                <div style={{ position: 'fixed', bottom: '2rem', right: '2rem', zIndex: 1000, animation: 'slideIn 0.3s ease-out' }}>
                    <div className={`alert alert-${statusMessage.type}`} style={{ margin: 0, boxShadow: '0 4px 6px rgba(0,0,0,0.1)', border: 'none' }}>
                        {statusMessage.type === 'success' ? <Check size={18} /> : <AlertCircle size={18} />}
                        <span>{statusMessage.text}</span>
                    </div>
                </div>
            )}

            {loading && (
                <div className="loading" style={{ margin: '1rem 0' }}>
                    <Loader size={24} className="spinner" />
                    <span style={{ marginLeft: '10px' }}>Loading source form structure...</span>
                </div>
            )}

            {error && (
                <div className="alert alert-error" style={{ margin: '1rem 0' }}>
                    <AlertCircle size={18} />
                    <span>{error}</span>
                </div>
            )}

            <div className="form-section">
                <div className="section-title">
                    Configuration for {selectedDataSet ? 'DataSet' : 'Program'}: {selectedDataSet?.displayName || selectedProgram?.displayName}
                </div>

                {mappings.length === 0 ? (
                    <div className="alert alert-info">
                        <AlertCircle size={18} />
                        <span>No mappings defined yet. Click the button below to start mapping fields.</span>
                    </div>
                ) : (
                    <div className="mapping-table-container">
                        <table className="mapping-table">
                            <thead>
                                <tr>
                                    <th>DHIS2 Element</th>
                                    <th>Source Field</th>
                                    <th style={{ width: '50px' }}></th>
                                </tr>
                            </thead>
                            <tbody>
                                {mappings.map(mapping => {
                                    const selectedDE = dataElements.find(de => de.id === mapping.dhis2Element);
                                    const odkField = formFields.find(f => f.id === mapping.odkField);

                                    // Robust check for option set
                                    const hasOptionSet = selectedDE?.optionSet?.options?.length > 0;
                                    const isOdkSelect = odkField?.type?.includes('select');
                                    const showOptionMapping = hasOptionSet || isOdkSelect;

                                    return (
                                        <React.Fragment key={mapping.id}>
                                            <tr>
                                                <td>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                        <select
                                                            className="select-field"
                                                            value={mapping.dhis2Element}
                                                            onChange={(e) => updateMapping(mapping.id, 'dhis2Element', e.target.value)}
                                                            style={{ flex: 1, border: hasOptionSet ? '2px solid #ecdcfb' : '1px solid #e5e7eb' }}
                                                        >
                                                            <option value="">Select data element...</option>
                                                            {dataElements.map(de => (
                                                                <option key={de.id} value={de.id}>
                                                                    {de.displayName} {de.optionSet ? '📊' : ''}
                                                                </option>
                                                            ))}
                                                        </select>
                                                    </div>
                                                </td>
                                                <td>
                                                    <select
                                                        className="select-field"
                                                        value={mapping.odkField}
                                                        onChange={(e) => updateMapping(mapping.id, 'odkField', e.target.value)}
                                                        style={{ border: isOdkSelect ? '2px solid #ecdcfb' : '1px solid #e5e7eb' }}
                                                    >
                                                        <option value="">Select form field...</option>
                                                        {formFields.map(field => (
                                                            <option key={field.id} value={field.id}>
                                                                {field.label} ({field.type})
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
                                            {showOptionMapping && (
                                                <tr className="option-mapping-row" style={{ backgroundColor: '#f5f3ff' }}>
                                                    <td colSpan="3" style={{ padding: '0 0 1.5rem 3rem' }}>
                                                        <div style={{ borderLeft: '3px solid #7c3aed', paddingLeft: '1.5rem', marginTop: '0.75rem' }}>
                                                            <div style={{ fontSize: '0.85rem', fontWeight: 'bold', color: '#6d28d9', marginBottom: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                                    <BarChart2 size={16} />
                                                                    Option Mapping: {selectedDE?.displayName || '...'} ↔ {odkField?.label || '...'}
                                                                </div>
                                                                <div style={{ display: 'flex', gap: '8px' }}>
                                                                    <button
                                                                        onClick={() => refreshMetadata(mapping.id)}
                                                                        style={{ background: '#ede9fe', color: '#7c3aed', border: 'none', borderRadius: '4px', padding: '4px 8px', fontSize: '0.7rem', display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}
                                                                        title="Refresh Metadata"
                                                                    >
                                                                        <RefreshCw size={12} /> Refresh
                                                                    </button>
                                                                    {hasOptionSet && odkField?.options?.length > 0 && (
                                                                        <button
                                                                            onClick={() => autoMapOptions(mapping.id)}
                                                                            style={{ background: '#7c3aed', color: 'white', border: 'none', borderRadius: '4px', padding: '4px 8px', fontSize: '0.7rem', display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}
                                                                        >
                                                                            <Zap size={12} /> Auto-Map
                                                                        </button>
                                                                    )}
                                                                </div>
                                                            </div>

                                                            {loadingMetadata[mapping.dhis2Element] ? (
                                                                <div className="alert alert-info" style={{ marginBottom: '1rem', padding: '0.5rem' }}>
                                                                    <Loader size={12} className="spinner" />
                                                                    <span style={{ fontSize: '0.75rem', marginLeft: '8px' }}>
                                                                        Loading options from DHIS2...
                                                                    </span>
                                                                </div>
                                                            ) : !hasOptionSet && selectedDE && (
                                                                <div className="alert alert-info" style={{ marginBottom: '1rem', padding: '0.5rem' }}>
                                                                    <AlertCircle size={12} />
                                                                    <span style={{ fontSize: '0.75rem', marginLeft: '8px' }}>
                                                                        No DHIS2 options found for this element. Verify if it has an Option Set in DHIS2.
                                                                    </span>
                                                                </div>
                                                            )}

                                                            {/* Step 1: Add new pair section */}
                                                            <div style={{ backgroundColor: 'white', padding: '1rem', borderRadius: '8px', border: '1px solid #e5e7eb', marginBottom: '1rem', boxShadow: '0 1px 3px rgba(0,0,0,0.1)' }}>
                                                                <div style={{ fontSize: '0.7rem', color: '#6b7280', textTransform: 'uppercase', marginBottom: '0.75rem', fontWeight: '600' }}>
                                                                    Map a new option pair
                                                                </div>
                                                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: '1rem', alignItems: 'end' }}>
                                                                    <div>
                                                                        <label style={{ display: 'block', fontSize: '0.7rem', color: '#9ca3af', marginBottom: '4px' }}>DHIS2 Option</label>
                                                                        <select
                                                                            className="select-field"
                                                                            value={activeOptionMapping[mapping.id]?.dhis2Code || ''}
                                                                            onChange={(e) => setActiveOptionMapping(prev => ({
                                                                                ...prev,
                                                                                [mapping.id]: { ...(prev[mapping.id] || {}), dhis2Code: e.target.value }
                                                                            }))}
                                                                            style={{ height: '36px', fontSize: '0.85rem' }}
                                                                        >
                                                                            <option value="">Choose DHIS2 option...</option>
                                                                            {selectedDE?.optionSet?.options?.map(opt => (
                                                                                <option key={opt.id} value={opt.code}>{opt.displayName}</option>
                                                                            ))}
                                                                        </select>
                                                                    </div>
                                                                    <div>
                                                                        <label style={{ display: 'block', fontSize: '0.7rem', color: '#9ca3af', marginBottom: '4px' }}>Source Choice (ODK)</label>
                                                                        {(() => {
                                                                            const odkField = formFields.find(f => f.id === mapping.odkField);
                                                                            const hasChoices = odkField?.options && odkField.options.length > 0;

                                                                            if (hasChoices) {
                                                                                return (
                                                                                    <select
                                                                                        className="select-field"
                                                                                        value={activeOptionMapping[mapping.id]?.odkValue || ''}
                                                                                        onChange={(e) => setActiveOptionMapping(prev => ({
                                                                                            ...prev,
                                                                                            [mapping.id]: { ...(prev[mapping.id] || {}), odkValue: e.target.value }
                                                                                        }))}
                                                                                        style={{ height: '36px', fontSize: '0.85rem' }}
                                                                                    >
                                                                                        <option value="">Choose source choice...</option>
                                                                                        {odkField.options.map(opt => (
                                                                                            <option key={opt.value} value={opt.value}>{opt.label}</option>
                                                                                        ))}
                                                                                    </select>
                                                                                );
                                                                            }
                                                                            return (
                                                                                <input
                                                                                    type="text"
                                                                                    className="input-field"
                                                                                    placeholder="Enter value manually..."
                                                                                    value={activeOptionMapping[mapping.id]?.odkValue || ''}
                                                                                    onChange={(e) => setActiveOptionMapping(prev => ({
                                                                                        ...prev,
                                                                                        [mapping.id]: { ...(prev[mapping.id] || {}), odkValue: e.target.value }
                                                                                    }))}
                                                                                    style={{ height: '36px', fontSize: '0.85rem' }}
                                                                                />
                                                                            );
                                                                        })()}
                                                                    </div>
                                                                    <button
                                                                        className="btn-primary"
                                                                        onClick={() => addOptionPair(mapping.id)}
                                                                        disabled={!activeOptionMapping[mapping.id]?.dhis2Code || !activeOptionMapping[mapping.id]?.odkValue}
                                                                        style={{ height: '36px', display: 'flex', alignItems: 'center', gap: '4px', padding: '0 1rem' }}
                                                                    >
                                                                        <Check size={16} />
                                                                        <span>Map</span>
                                                                    </button>
                                                                </div>
                                                            </div>

                                                            {/* Step 2: List of active mappings */}
                                                            {Object.keys(mapping.optionMappings || {}).length > 0 && (
                                                                <div style={{ backgroundColor: '#ffffff', borderRadius: '8px', overflow: 'hidden', border: '1px solid #e5e7eb' }}>
                                                                    <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                                                                        <thead>
                                                                            <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e5e7eb' }}>
                                                                                <th style={{ textAlign: 'left', padding: '0.75rem', fontSize: '0.7rem', color: '#64748b', textTransform: 'uppercase', width: '45%' }}>DHIS2 Value</th>
                                                                                <th style={{ textAlign: 'left', padding: '0.75rem', fontSize: '0.7rem', color: '#64748b', textTransform: 'uppercase', width: '45%' }}>ODK Value</th>
                                                                                <th style={{ width: '10%' }}></th>
                                                                            </tr>
                                                                        </thead>
                                                                        <tbody>
                                                                            {Object.entries(mapping.optionMappings).map(([code, value]) => {
                                                                                const dhis2Opt = selectedDE?.optionSet?.options?.find(o => o.code === code);
                                                                                const odkField = formFields.find(f => f.id === mapping.odkField);
                                                                                const odkChoice = odkField?.options?.find(o => o.value === value);

                                                                                return (
                                                                                    <tr key={code} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                                                                        <td style={{ padding: '0.6rem 0.75rem', fontSize: '0.85rem', color: '#334155', fontWeight: '500' }}>
                                                                                            {dhis2Opt?.displayName || code}
                                                                                        </td>
                                                                                        <td style={{ padding: '0.6rem 0.75rem', fontSize: '0.85rem', color: '#334155' }}>
                                                                                            {odkChoice?.label || value} <span style={{ color: '#94a3b8', fontSize: '0.75rem' }}>({value})</span>
                                                                                        </td>
                                                                                        <td style={{ padding: '0.6rem 0.75rem', textAlign: 'right' }}>
                                                                                            <button
                                                                                                onClick={() => removeOptionPair(mapping.id, code)}
                                                                                                style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', padding: '4px' }}
                                                                                            >
                                                                                                <Trash2 size={14} />
                                                                                            </button>
                                                                                        </td>
                                                                                    </tr>
                                                                                );
                                                                            })}
                                                                        </tbody>
                                                                    </table>
                                                                </div>
                                                            )}
                                                        </div>
                                                    </td>
                                                </tr>
                                            )}
                                        </React.Fragment>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}

                <button className="add-mapping-btn" onClick={addMapping} style={{ marginTop: '1rem' }}>
                    <Plus size={18} />
                    <span>Add New Mapping</span>
                </button>
            </div>
        </div>
    );
};

export default DEMappingTab;
