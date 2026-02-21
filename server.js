const express = require('express');
const axios = require('axios');
const cors = require('cors');

const app = express();
const PORT = 5000;

app.use(cors());
app.use(express.json());

// Helper to construct Auth Header
const getAuthHeader = (username, password) => {
    return {
        'Authorization': `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`,
        'Accept': 'application/json'
    };
};

// Route to get forms (Supports both Kobo and ODK)
app.post('/api/fetch-forms', async (req, res) => {
    const { url, username, password, serverType } = req.body;
    console.log('fetch-forms request body:', { url, username, serverType }); // DEBUG

    if (!url) {
        return res.status(400).json({ error: 'URL is required' });
    }

    const cleanUrl = url.replace(/\/$/, '');

    try {
        let endpoint;
        if (serverType === 'kobo') {
            endpoint = `${cleanUrl}/api/v2/assets.json?q=asset_type:survey`;
            console.log('Fetching forms from:', endpoint); // DEBUG
            const response = await axios.get(endpoint, { headers: getAuthHeader(username, password) });
            const forms = response.data.results.map(f => ({ id: f.uid, name: f.name, type: 'kobo' }));
            return res.json(forms);
        } else {
            // ODK Logic
            console.log('Fetching ODK projects from:', `${cleanUrl}/v1/projects`); // DEBUG
            const projectsRes = await axios.get(`${cleanUrl}/v1/projects`, { headers: getAuthHeader(username, password) });
            const projectId = projectsRes.data[0]?.id;
            if (!projectId) throw new Error('No ODK projects found.');

            const formsRes = await axios.get(`${cleanUrl}/v1/projects/${projectId}/forms`, { headers: getAuthHeader(username, password) });
            const forms = formsRes.data.map(f => ({ id: f.xmlFormId, name: f.name, type: 'odk' }));
            return res.json(forms);
        }
    } catch (error) {
        console.error('Proxy Error:', error.message);
        res.status(error.response?.status || 500).json({ error: error.message });
    }
});

// Route to get form schema
app.post('/api/fetch-schema', async (req, res) => {
    const { url, username, password, serverType, formId } = req.body;
    const cleanUrl = url.replace(/\/$/, '');

    try {
        let endpoint;
        if (serverType === 'kobo') {
            endpoint = `${cleanUrl}/api/v2/assets/${formId}.json`;
            const response = await axios.get(endpoint, { headers: getAuthHeader(username, password) });

            console.log('--- DEBUG: Raw Kobo Response ---');
            console.log('Survey Elements Count:', response.data.content?.survey?.length);
            if (response.data.content?.survey?.length > 0) {
                // Log first few elements to see structure
                console.log('First 3 Raw Elements:', JSON.stringify(response.data.content.survey.slice(0, 3), null, 2));
            } else {
                console.log('WARNING: response.data.content.survey is empty or undefined');
                console.log('Full Response Data Keys:', Object.keys(response.data));
            }

            // Filter out metadata and non-data fields
            const ignoredTypes = ['start', 'end', 'today', 'deviceid', 'phonenumber', 'username', 'email', 'audit', 'calculate', 'note'];

            const choices = response.data.content?.choices || [];
            const questions = response.data.content?.survey?.filter(i => {
                const name = i.name || i.$autoname || i.$xpath;
                const keep = name && !i.type.includes('group') && !ignoredTypes.includes(i.type);
                return keep;
            }).map(i => {
                let label = i.label;
                const name = i.name || i.$autoname || i.$xpath;

                // Handle various label formats (Array, Object/Map, String)
                if (Array.isArray(label)) label = label[0];
                else if (typeof label === 'object' && label !== null) label = Object.values(label)[0];

                // Extract choices for this field if it's a select field
                let options = null;
                if (i.select_from_list_name) {
                    options = choices
                        .filter(c => c.list_name === i.select_from_list_name)
                        .map(c => {
                            let cLabel = c.label;
                            if (Array.isArray(cLabel)) cLabel = cLabel[0];
                            else if (typeof cLabel === 'object' && cLabel !== null) cLabel = Object.values(cLabel)[0];
                            return {
                                value: c.name,
                                label: cLabel || c.name
                            };
                        });
                }

                return {
                    id: name,
                    label: label || name,
                    type: i.type,
                    options: options
                };
            }) || [];

            console.log('--- DEBUG: Processed Questions with Options ---');
            console.log('Final Questions Count:', questions.length);
            const questionsWithChoices = questions.filter(q => q.options);
            console.log('Questions with Choices:', questionsWithChoices.length);

            return res.json({ questions });
        } else {
            endpoint = `${cleanUrl}/v1/projects/1/forms/${formId}.json`;
            console.log('--- DEBUG: Raw ODK Response ---');
            const response = await axios.get(endpoint, { headers: getAuthHeader(username, password) });

            const rawFields = response.data.fields || response.data || [];
            console.log('ODK Fields Count:', rawFields.length);

            const questions = rawFields.map(f => {
                const name = f.name || f.path;
                let options = null;

                // ODK Central JSON often puts choices in 'children' for select fields
                if (f.type?.includes('select') && f.children) {
                    options = f.children.map(c => ({
                        value: c.name || c.id,
                        label: c.label || c.name || c.id
                    }));
                }

                return {
                    id: name,
                    label: name,
                    type: f.type,
                    options: options
                };
            });

            return res.json({ questions });
        }
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Route to get submissions (Supports both Kobo and ODK)
app.post('/api/fetch-submissions', async (req, res) => {
    const { url, username, password, serverType, projectId, formId } = req.body;
    console.log('fetch-submissions request body:', { url, username, serverType, formId }); // DEBUG

    if (!url) {
        return res.status(400).json({ error: 'URL is required' });
    }

    const cleanUrl = url.replace(/\/$/, '');

    try {
        let endpoint;
        if (serverType === 'kobo') {
            // Kobo submissions endpoint
            endpoint = `${cleanUrl}/api/v2/assets/${formId}/data.json`;
            console.log('Fetching submissions from:', endpoint); // DEBUG
            const response = await axios.get(endpoint, { headers: getAuthHeader(username, password) });
            const results = response.data.results || [];
            console.log(`Successfully fetched ${results.length} submissions from Kobo.`);
            return res.json(results);
        } else {
            // ODK Submissions Logic
            // If projectId is generic '1' or not provided, we might need to find it again, but usually it's passed or 1 for ODK Central default
            const pId = projectId || 1;
            endpoint = `${cleanUrl}/v1/projects/${pId}/forms/${formId}/submissions`;
            console.log('Fetching submissions from:', endpoint); // DEBUG
            const response = await axios.get(endpoint, { headers: getAuthHeader(username, password) });
            return res.json(response.data);
        }
    } catch (error) {
        console.error('Submission Fetch Error:', error.message);
        res.status(error.response?.status || 500).json({ error: error.message });
    }
});

app.listen(PORT, () => console.log(`🚀 Bridge Backend running on http://localhost:${PORT}`));
