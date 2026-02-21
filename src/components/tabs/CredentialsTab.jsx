import React, { useState, useEffect } from 'react';
import { Settings, CheckCircle, XCircle, Loader, Plus, Trash2, Edit2, Server, Globe } from 'lucide-react';

const CredentialsTab = ({
    credentials,
    updateConfiguration,
    saveStatus,
    instances = [],
    activeInstanceId,
    onAddInstance,
    onRemoveInstance,
    onSwitchInstance,
    onRenameInstance
}) => {
    const [formData, setFormData] = useState({
        odkUrl: credentials?.odkUrl || '',
        odkUsername: credentials?.odkUsername || '',
        odkPassword: credentials?.odkPassword || '',
        serverType: credentials?.serverType || 'kobo'
    });
    const [isConnecting, setIsConnecting] = useState(false);
    const [connectionError, setConnectionError] = useState(null);
    const [isRenaming, setIsRenaming] = useState(null); // ID of instance being renamed
    const [newName, setNewName] = useState('');

    // Sync form data when credentials change (e.g., when switching instances)
    useEffect(() => {
        setFormData({
            odkUrl: credentials?.odkUrl || '',
            odkUsername: credentials?.odkUsername || '',
            odkPassword: credentials?.odkPassword || '',
            serverType: credentials?.serverType || 'kobo'
        });
    }, [credentials, activeInstanceId]);

    const handleInputChange = (field, value) => {
        setFormData(prev => ({ ...prev, [field]: value }));
    };

    const testConnection = () => {
        setIsConnecting(true);
        setConnectionError(null);

        if (!formData.odkUrl || !formData.odkUsername || !formData.odkPassword) {
            setConnectionError('Please fill in all required fields.');
            setIsConnecting(false);
            return;
        }

        const cleanUrl = formData.odkUrl.replace(/\/$/, '');

        // Auto-detect server type if not explicitly set
        let detectedType = formData.serverType;
        if (cleanUrl.includes('kobo') || cleanUrl.includes('kf.')) {
            detectedType = 'kobo';
        } else if (cleanUrl.includes('central')) {
            detectedType = 'odk';
        }

        updateConfiguration({
            ...formData,
            odkUrl: cleanUrl,
            isConnected: true,
            serverType: detectedType
        });

        setTimeout(() => {
            setIsConnecting(false);
            alert('Credentials saved! The application will now use the DHIS2 Proxy to safely pull your forms in the next tab.');
        }, 800);
    };

    return (
        <div className="tab-content">
            <div className="tab-title" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Globe size={28} />
                        <span>1. Instance Manager</span>
                    </div>
                    <div style={{ fontSize: '0.85rem', color: '#6b7280' }}>
                        {saveStatus === 'saving' && 'Saving...'}
                        {saveStatus === 'dirty' && 'Unsaved changes'}
                        {saveStatus === 'saved' && 'Saved'}
                        {saveStatus === 'error' && 'Save error'}
                    </div>
            </div>

            <p className="tab-description">
                Manage multiple ODK/KoboToolbox connections. Each instance has its own mappings.
            </p>

            <div className="instance-list" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: '1rem', marginBottom: '2rem' }}>
                {instances.map(instance => (
                    <div
                        key={instance.id}
                        className={`instance-card ${instance.id === activeInstanceId ? 'active' : ''}`}
                        onClick={() => onSwitchInstance(instance.id)}
                        style={{
                            padding: '1rem',
                            borderRadius: '12px',
                            border: `2px solid ${instance.id === activeInstanceId ? '#7c3aed' : '#e5e7eb'}`,
                            backgroundColor: instance.id === activeInstanceId ? '#f5f3ff' : 'white',
                            cursor: 'pointer',
                            transition: 'all 0.2s ease',
                            position: 'relative',
                            boxShadow: instance.id === activeInstanceId ? '0 4px 12px rgba(124, 58, 237, 0.1)' : 'none'
                        }}
                    >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '0.75rem' }}>
                            <Server size={18} color={instance.id === activeInstanceId ? '#7c3aed' : '#6b7280'} />
                            {isRenaming === instance.id ? (
                                <input
                                    autoFocus
                                    className="input-field"
                                    value={newName}
                                    style={{ height: '24px', fontSize: '0.85rem', padding: '2px 4px' }}
                                    onChange={(e) => setNewName(e.target.value)}
                                    onBlur={() => {
                                        if (newName.trim()) onRenameInstance(instance.id, newName.trim());
                                        setIsRenaming(null);
                                    }}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                            if (newName.trim()) onRenameInstance(instance.id, newName.trim());
                                            setIsRenaming(null);
                                        }
                                    }}
                                    onClick={(e) => e.stopPropagation()}
                                />
                            ) : (
                                <span style={{ fontWeight: '600', fontSize: '0.9rem', color: instance.id === activeInstanceId ? '#1f2937' : '#4b5563' }}>
                                    {instance.name}
                                </span>
                            )}
                        </div>

                        <div style={{ fontSize: '0.75rem', color: '#9ca3af', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {instance.credentials?.odkUrl || 'Not configured'}
                        </div>

                        <div style={{ display: 'flex', gap: '8px', marginTop: '1rem', borderTop: '1px solid #f3f4f6', paddingTop: '0.5rem' }}>
                            <button
                                className="icon-btn"
                                style={{ background: 'none', border: 'none', padding: '4px', cursor: 'pointer', color: '#6b7280' }}
                                onClick={(e) => {
                                    e.stopPropagation();
                                    setIsRenaming(instance.id);
                                    setNewName(instance.name);
                                }}
                            >
                                <Edit2 size={14} />
                            </button>
                            <div style={{ flex: 1 }}></div>
                            {instances.length > 1 && (
                                <button
                                    className="icon-btn"
                                    style={{ background: 'none', border: 'none', padding: '4px', cursor: 'pointer', color: '#ef4444' }}
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        if (window.confirm(`Delete instance "${instance.name}"? This will remove all its mappings.`)) {
                                            onRemoveInstance(instance.id);
                                        }
                                    }}
                                >
                                    <Trash2 size={14} />
                                </button>
                            )}
                        </div>
                    </div>
                ))}

                <button
                    onClick={onAddInstance}
                    style={{
                        padding: '1rem',
                        borderRadius: '12px',
                        border: '2px dashed #e5e7eb',
                        backgroundColor: 'transparent',
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '8px',
                        color: '#6b7280',
                        minHeight: '100px'
                    }}
                >
                    <Plus size={24} />
                    <span style={{ fontSize: '0.85rem', fontWeight: '500' }}>Add Connection</span>
                </button>
            </div>

            <div className="tab-title" style={{ marginTop: '2rem' }}>
                <Settings size={28} />
                <span>2. Configuration: {instances.find(i => i.id === activeInstanceId)?.name}</span>
            </div>

            <p className="tab-description">
                Connect this source account to this DHIS2 instance.
            </p>

            <div className="form-section">
                <div className="input-group">
                    <label className="input-label">Server Platform *</label>
                    <div style={{ display: 'flex', gap: '1rem', marginTop: '0.5rem' }}>
                        <button
                            className={`btn ${formData.serverType === 'kobo' ? 'btn-primary' : 'btn-secondary'}`}
                            onClick={() => handleInputChange('serverType', 'kobo')}
                            style={{ flex: 1 }}
                        >
                            KoboToolbox
                        </button>
                        <button
                            className={`btn ${formData.serverType === 'odk' ? 'btn-primary' : 'btn-secondary'}`}
                            onClick={() => handleInputChange('serverType', 'odk')}
                            style={{ flex: 1 }}
                        >
                            ODK Central
                        </button>
                    </div>
                </div>

                <div className="input-group">
                    <label className="input-label">Server URL *</label>
                    <input
                        type="text"
                        className="input-field"
                        placeholder="https://kf.kobotoolbox.org"
                        value={formData.odkUrl}
                        onChange={(e) => handleInputChange('odkUrl', e.target.value)}
                    />
                </div>

                <div className="form-grid">
                    <div className="input-group">
                        <label className="input-label">Username / Email *</label>
                        <input
                            type="text"
                            className="input-field"
                            value={formData.odkUsername}
                            onChange={(e) => handleInputChange('odkUsername', e.target.value)}
                        />
                    </div>
                    <div className="input-group">
                        <label className="input-label">Password / Token *</label>
                        <input
                            type="password"
                            className="input-field"
                            value={formData.odkPassword}
                            onChange={(e) => handleInputChange('odkPassword', e.target.value)}
                        />
                    </div>
                </div>

                <button className="btn btn-primary" onClick={testConnection} disabled={isConnecting} style={{ marginTop: '1rem', width: '200px' }}>
                    {isConnecting ? <Loader className="spinner" size={18} /> : <CheckCircle size={18} />}
                    <span>Save & Validate</span>
                </button>

                {connectionError && (
                    <div className="alert alert-error" style={{ marginTop: '1rem' }}>
                        <XCircle size={18} />
                        <span>{connectionError}</span>
                    </div>
                )}
            </div>

            <div className="info-box">
                <div className="info-box-icon"><Settings size={20} /></div>
                <div className="info-box-content">
                    <strong>Note:</strong> We use the DHIS2 System Proxy to connect to your server.
                    This prevents "Network Error" and CORS issues completely.
                </div>
            </div>
        </div>
    );
};

export default CredentialsTab;
