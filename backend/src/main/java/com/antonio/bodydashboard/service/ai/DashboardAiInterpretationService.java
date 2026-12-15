package com.antonio.bodydashboard.service.ai;

import org.springframework.stereotype.Service;

@Service
public class DashboardAiInterpretationService {

    private final AiProvider aiInterpretationProvider;

    public DashboardAiInterpretationService(AiProvider aiInterpretationProvider) {
        this.aiInterpretationProvider = aiInterpretationProvider;
    }

    public DashboardAiInterpretation interpret(DashboardAnalysisContext context) {
        return aiInterpretationProvider.interpretDashboard(context);
    }
}
