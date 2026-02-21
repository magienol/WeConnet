import React, { useState, useEffect } from 'react';
import { Database, Loader, AlertCircle } from 'lucide-react';
import { useDataQuery } from '@dhis2/app-runtime';
import odkService from '../../services/odkService.js';

const DHIS2_METADATA_QUERY = {
    dataSets: {
        resource: 'dataSets',
        params: {
            fields: ['id', 'displayName', 'dataSetElements[dataElement[id,displayName,valueType,optionSet[id,displayName,options[id,displayName,code]]]]'],
            paging: 'false',
        },
    },
    programs: {
        resource: 'programs',
        params: {
            fields: ['id', 'displayName', 'programStages[id,displayName,programStageDataElements[dataElement[id,displayName,valueType,optionSet[id,displayName,options[id,displayName,code]]]]]'],
            paging: 'false',
            filter: 'programType:eq:WITHOUT_REGISTRATION',
        },
    },
};

const DataSetFormTab = ({ dataSetForm, updateConfiguration, isODKConnected, credentials, saveStatus }) => {
    const [loadingForms, setLoadingForms] = useState(false);
    const [odkForms, setOdkForms] = useState([]);
    const [odkError, setOdkError] = useState(null);

    // Using optional chaining and default values to prevent crashes
    const selectedEntityId = dataSetForm?.selectedDataSet?.id || dataSetForm?.selectedProgram?.id || '';
    const selectedFormId = dataSetForm?.selectedForm?.id || '';

    const { loading: loadingDHIS2, error: dhis2Error, data } = useDataQuery(DHIS2_METADATA_QUERY);

    useEffect(() => {
        if (isODKConnected && credentials) {
            loadODKForms();
        }
    }, [isODKConnected, credentials]);

    const loadODKForms = async () => {
        setLoadingForms(true);
        setOdkError(null);
        try {
            odkService.setCredentials(
                credentials.odkUrl,
                credentials.odkUsername,
                credentials.odkPassword,
                credentials.serverType || 'odk'
            );

            const forms = await odkService.getForms();
            setOdkForms(forms || []);

            if (!forms || forms.length === 0) {
                setOdkError('No forms found on the source server.');
            }
        } catch (error) {
            console.error('Error loading forms:', error);
            setOdkError(`Connection Error: ${error.message}. Check your credentials and CORS settings.`);
            setOdkForms([]);
        } finally {
            setLoadingForms(false);
        }
    };

    const handleEntityChange = (e) => {
        const id = e.target.value;
        if (!id) {
            updateConfiguration('dataSetForm', { selectedDataSet: null, selectedProgram: null });
            return;
        }

        const dataSets = data?.dataSets?.dataSets || [];
        const programs = data?.programs?.programs || [];

        const ds = dataSets.find(item => item.id === id);
        if (ds) {
            updateConfiguration('dataSetForm', { selectedDataSet: ds, selectedProgram: null });
            return;
        }

        const pg = programs.find(item => item.id === id);
        if (pg) {
            updateConfiguration('dataSetForm', { selectedDataSet: null, selectedProgram: pg });
        }
    };

    const handleFormChange = (e) => {
        const id = e.target.value;
        const form = odkForms.find(f => f.id === id);
        updateConfiguration('dataSetForm', { selectedForm: form || null });
    };

    if (!isODKConnected) {
        return (
            <div className="tab-content">
                <div className="tab-title" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <Database size={28} />
                                <span>2. Data Set & Form</span>
                            </div>
                            <div style={{ fontSize: '0.85rem', color: '#6b7280' }}>
                                {saveStatus === 'saving' && 'Saving...'}
                                {saveStatus === 'dirty' && 'Unsaved changes'}
                                {saveStatus === 'saved' && 'Saved'}
                                {saveStatus === 'error' && 'Save error'}
                            </div>
                        </div>
                <div className="alert alert-warning">
                    <AlertCircle size={18} />
                    <span>Please connect to your source server in the Credentials tab first.</span>
                </div>
            </div>
        );
    }

    return (
        <div className="tab-content">
            <div className="tab-title">
                <Database size={28} />
                <span>2. Data Set & Form</span>
            </div>
            <p className="tab-description">
                Link a DHIS2 entity to your {credentials?.serverType === 'kobo' ? 'KoboToolbox' : 'ODK'} source form.
            </p>

            {(loadingDHIS2 || loadingForms) && (
                <div className="loading">
                    <Loader size={24} className="spinner" />
                    <span style={{ marginLeft: '12px' }}>Loading source and destination metadata...</span>
                </div>
            )}

            {dhis2Error && (
                <div className="alert alert-error">
                    <AlertCircle size={18} />
                    <span>DHIS2 Error: {dhis2Error.message}</span>
                </div>
            )}

            {odkError && (
                <div className="alert alert-error">
                    <AlertCircle size={18} />
                    <span>Source Error: {odkError}</span>
                </div>
            )}

            <div className="form-section">
                <div className="form-grid">
                    <div className="input-group">
                        <label className="input-label">Destination DHIS2 Entity *</label>
                        <select
                            className="select-field"
                            value={selectedEntityId}
                            onChange={handleEntityChange}
                        >
                            <option value="">Select a Data Set or Program...</option>
                            <optgroup label="Data Sets">
                                {data?.dataSets?.dataSets?.map(ds => (
                                    <option key={ds.id} value={ds.id}>{ds.displayName}</option>
                                ))}
                            </optgroup>
                            <optgroup label="Programs (Event-based)">
                                {data?.programs?.programs?.map(p => (
                                    <option key={p.id} value={p.id}>{p.displayName}</option>
                                ))}
                            </optgroup>
                        </select>
                    </div>

                    <div className="input-group">
                        <label className="input-label">Source Form *</label>
                        <select
                            className="select-field"
                            value={selectedFormId}
                            onChange={handleFormChange}
                        >
                            <option value="">Select a source form...</option>
                            {odkForms.map(form => (
                                <option key={form.id} value={form.id}>{form.name}</option>
                            ))}
                        </select>
                    </div>
                </div>

                {selectedEntityId && selectedFormId && (
                    <div className="alert alert-success" style={{ marginTop: '1.5rem' }}>
                        <Database size={18} />
                        <span>Successfully linked. You can now proceed to Data Element Mapping.</span>
                    </div>
                )}
            </div>
        </div>
    );
};

export default DataSetFormTab;
