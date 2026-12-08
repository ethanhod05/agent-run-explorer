# Workflow run

## Status
completed

## Execution ID
20261112_114027

## Summary
```json
{
  "execution": {
    "execution_id": "20261112_114027",
    "analysis_date": "2026-11-12 11:40:57",
    "input_file": null,
    "tickers": [
      "FPS"
    ],
    "output_files": [
      "output/alpha_investment_report_20261112_114027.md"
    ],
    "agent_count": 4,
    "task_count": 3,
    "model": "gpt-4o-mini",
    "prompt_version": "v2",
    "elapsed_seconds": 27.1,
    "tool_calls_made": 2,
    "trace_file": "output/traces/trace_20261112_114027.json",
    "ticker_grounding_rate": 1.0,
    "numeric_grounding_rate": 1.0,
    "ungrounded_tickers": [],
    "grounding_retried": false,
    "grounding_passed": true,
    "thesis_consistency_rate": 1.0,
    "inconsistent_tickers": [],
    "thesis_passed": true,
    "trajectory_severity": "ok",
    "trajectory_passed": true,
    "repeated_call_tickers": [],
    "total_tool_calls_in_trajectory": 2,
    "total_tokens": 68515,
    "prompt_tokens": 56820,
    "cached_prompt_tokens": 12288,
    "completion_tokens": 11695,
    "successful_requests": 46,
    "estimated_cost_usd": 0.0146184
  },
  "evaluations": {
    "grounding": {
      "reported_tickers": [
        "FPS"
      ],
      "traced_tickers": [
        "FPS"
      ],
      "ungrounded_tickers": [],
      "used_fallback_parsing": false,
      "ticker_grounding_rate": 1.0,
      "numeric_grounding_rate": 1.0,
      "per_ticker": [
        {
          "ticker": "FPS",
          "in_trace": true,
          "claimed_numbers": [
            -87482752.0,
            0.0,
            0.18,
            0.23,
            0.24,
            0.38,
            0.74,
            1.0,
            1.54,
            2.0,
            3.0,
            4.0,
            5.0,
            5.09,
            5.8,
            6.0,
            10.45,
            11.21,
            12.8,
            17.0,
            22.68,
            35.0,
            51.77,
            75.6,
            94.3,
            104.82,
            128.3,
            2026.0,
            2027.0,
            97477000.0,
            703771008.0,
            7234575360.0
          ],
          "unverified_numbers": []
        }
      ]
    },
    "thesis": {
      "per_ticker": [
        {
          "ticker": "FPS",
          "applicable": true,
          "call": "BUY",
          "fundamental_score": 4.0,
          "signals": [
            [
              "Revenue Growth",
              "94.3%",
              1.0
            ],
            [
              "Earnings Growth",
              "0.0%",
              -1.0
            ],
            [
              "Upside Potential",
              "128.3%",
              1.5
            ],
            [
              "Net Margin",
              "5.8%",
              1.0
            ],
            [
              "Operating Margin",
              "12.8%",
              0.75
            ],
            [
              "Current Ratio",
              1.54,
              0.5
            ],
            [
              "Debt/Equity",
              104.82,
              0.25
            ]
          ],
          "consistent": true,
          "reason": null
        }
      ],
      "inconsistent_tickers": [],
      "thesis_consistency_rate": 1.0
    },
    "trajectory": {
      "segments": [
        {
          "agent": "Quantitative Financial Analyst",
          "ticker": "FPS",
          "tool_call_count": 1,
          "completed": true,
          "severity": "ok",
          "violations": []
        },
        {
          "agent": "Market Intelligence Analyst",
          "ticker": "FPS",
          "tool_call_count": 1,
          "completed": true,
          "severity": "ok",
          "violations": []
        },
        {
          "agent": "Senior Portfolio Manager",
          "ticker": null,
          "tool_call_count": 0,
          "completed": true,
          "severity": "ok",
          "violations": []
        }
      ],
      "repeated_call_tickers": [],
      "total_tool_calls": 2,
      "total_tasks": 3,
      "severity": "ok",
      "trajectory_passed": true
    },
    "data_health": {
      "timestamp": "2026-11-12T16:40:30.561355+00:00",
      "canary_ticker": "AAPL",
      "sources": {
        "yfinance_fundamentals": {
          "status": "ok",
          "detail": "real fundamentals returned"
        },
        "yfinance_news": {
          "status": "fail",
          "detail": "exception: *** YAHOO! FINANCE IS CURRENTLY DOWN! ***\nOur engineers are working quickly to resolve the issue. Thank you for your patience."
        },
        "yfinance_market": {
          "status": "ok",
          "detail": "price history returned"
        },
        "sec_edgar_fundamentals": {
          "status": "ok",
          "detail": "real XBRL filings data returned"
        },
        "finnhub_quote": {
          "status": "ok",
          "detail": "real quote returned"
        },
        "finnhub_news": {
          "status": "ok",
          "detail": "5 articles returned"
        }
      },
      "coverage": {
        "fundamentals": {
          "status": "ok",
          "via": "primary",
          "primary_detail": "real fundamentals returned"
        },
        "news": {
          "status": "degraded",
          "via": "fallback",
          "primary_detail": "exception: *** YAHOO! FINANCE IS CURRENTLY DOWN! ***\nOur engineers are working quickly to resolve the issue. Thank you for your patience.",
          "fallback_detail": "5 articles returned"
        },
        "market": {
          "status": "ok",
          "via": "primary",
          "primary_detail": "price history returned"
        }
      },
      "overall": "degraded"
    }
  }
}
```
