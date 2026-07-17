export const FEATURE_DEFINITIONS = {
  employerVerificationEnabled: {
    publicName: 'Employer verification',
    description: 'Official registry and supporting public employer research',
    environmentKey: 'FEATURE_EMPLOYER_VERIFICATION_ENABLED',
  },
  jobSafetyEnabled: {
    publicName: 'Job safety checks',
    description: 'Job advert risk signals and supporting scam research',
    environmentKey: 'FEATURE_JOB_SAFETY_ENABLED',
  },
  wageComplianceEnabled: {
    publicName: 'Wage compliance',
    description: 'Jurisdiction specific minimum wage checks using approved sources',
    environmentKey: 'FEATURE_WAGE_COMPLIANCE_ENABLED',
  },
  costOfLivingEnabled: {
    publicName: 'Cost of living',
    description: 'Cost of living and disposable income comparisons',
    environmentKey: 'FEATURE_COST_OF_LIVING_ENABLED',
  },
  relocationEnabled: {
    publicName: 'Relocation planning',
    description: 'Relocation cost and scenario comparisons',
    environmentKey: 'FEATURE_RELOCATION_ENABLED',
  },
  careerProfileEnabled: {
    publicName: 'Career profile',
    description: 'User controlled career profile and experience history',
    environmentKey: 'FEATURE_CAREER_PROFILE_ENABLED',
  },
  applicationTrackerEnabled: {
    publicName: 'Application tracker',
    description: 'Private job application tracking and reminders',
    environmentKey: 'FEATURE_APPLICATION_TRACKER_ENABLED',
  },
  atsAnalysisEnabled: {
    publicName: 'CV and ATS analysis',
    description: 'Grounded CV to job analysis with user review',
    environmentKey: 'FEATURE_ATS_ANALYSIS_ENABLED',
  },
  aiWritingEnabled: {
    publicName: 'AI writing assistance',
    description: 'Grounded writing assistance using confirmed user facts',
    environmentKey: 'FEATURE_AI_WRITING_ENABLED',
  },
  careerRecommendationsEnabled: {
    publicName: 'Career recommendations',
    description: 'Evidence based career and learning recommendations',
    environmentKey: 'FEATURE_CAREER_RECOMMENDATIONS_ENABLED',
  },
  jobRecommendationsEnabled: {
    publicName: 'Job recommendations',
    description: 'Consent aware job recommendations from approved sources',
    environmentKey: 'FEATURE_JOB_RECOMMENDATIONS_ENABLED',
  },
  mockInterviewsEnabled: {
    publicName: 'Mock interviews',
    description: 'Private recorded and live interview practice',
    environmentKey: 'FEATURE_MOCK_INTERVIEWS_ENABLED',
  },
  contractAnalysisEnabled: {
    publicName: 'Contract analysis',
    description: 'User reviewed contract extraction and explanation',
    environmentKey: 'FEATURE_CONTRACT_ANALYSIS_ENABLED',
  },
  payslipAnalysisEnabled: {
    publicName: 'Payslip analysis',
    description: 'User reviewed payslip extraction and comparison',
    environmentKey: 'FEATURE_PAYSLIP_ANALYSIS_ENABLED',
  },
  careerAssistantEnabled: {
    publicName: 'Career assistant',
    description: 'Consent aware conversational access to verified platform operations',
    environmentKey: 'FEATURE_CAREER_ASSISTANT_ENABLED',
  },
} as const;

export type FeatureKey = keyof typeof FEATURE_DEFINITIONS;

export const FEATURE_KEYS = Object.keys(FEATURE_DEFINITIONS) as FeatureKey[];

export function isFeatureKey(value: string): value is FeatureKey {
  return Object.hasOwn(FEATURE_DEFINITIONS, value);
}
