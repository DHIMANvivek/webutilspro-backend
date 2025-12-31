const { HfInference } = require('@huggingface/inference');

// Use the new router endpoint
const hf = new HfInference(process.env.HUGGINGFACE_API_KEY, {
    baseUrl: 'https://router.huggingface.co'
});

// AI Models Configuration
const MODELS = {
    ERROR_EXPLAINER: 'Salesforce/codet5-base',
    PROMPT_OPTIMIZER: 'facebook/bart-large-cnn',
    CODE_BERT: 'microsoft/codebert-base',
    GPT2: 'gpt2'
};

module.exports = {
    hf,
    MODELS
};
