const mockKoboResponse = {
    content: {
        survey: [
            { name: "start", type: "start", label: ["Start"] },
            { name: "end", type: "end", label: ["End"] },
            { name: "deviceid", type: "deviceid", label: ["Device ID"] },
            { name: "group_demo", type: "begin_group", label: ["Demographics"] },
            { name: "first_name", type: "text", label: ["First Name"] },
            { name: "age", type: "integer", label: ["Age"] },
            { name: "gender", type: "select_one gender_list", label: ["Gender"] },
            { name: "note_welcome", type: "note", label: ["Welcome!"] },
            { name: "group_demo", type: "end_group" },
            { name: "meta_audit", type: "audit" }
        ]
    }
};

const ignoredTypes = ['start', 'end', 'today', 'deviceid', 'phonenumber', 'username', 'email', 'audit', 'calculate', 'note'];

console.log('--- Testing Parsing Logic ---');

const questions = mockKoboResponse.content.survey.filter(i => {
    const keep = i.name && !i.type.includes('group') && !ignoredTypes.includes(i.type);
    if (!keep) console.log(`Dropped: ${i.name} (${i.type})`);
    return keep;
}).map(i => {
    let label = i.label;
    if (Array.isArray(label)) label = label[0];
    else if (typeof label === 'object' && label !== null) label = Object.values(label)[0];

    return {
        id: i.name,
        label: label || i.name,
        type: i.type
    };
});

console.log('--- Result ---');
console.log(JSON.stringify(questions, null, 2));

if (questions.length === 3 && questions.find(q => q.id === 'first_name')) {
    console.log('SUCCESS: Logic cleanly extracted valid questions.');
} else {
    console.log('FAILURE: Logic did not extract expected questions.');
}
