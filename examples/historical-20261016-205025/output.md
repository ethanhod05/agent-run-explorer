# Workflow run

## Status
completed

## Execution ID
20261016_205025

## Summary
```json
{
  "execution": {
    "execution_id": "20261016_205025",
    "analysis_date": "2026-10-16 20:50:43",
    "input_file": null,
    "tickers": [
      "CBRL"
    ],
    "output_files": [
      "output/alpha_investment_report_20261016_205025.md"
    ],
    "agent_count": 4,
    "task_count": 3,
    "model": "gpt-4o-mini",
    "prompt_version": "v2",
    "elapsed_seconds": 16.1,
    "tool_calls_made": 2,
    "trace_file": "output/traces/trace_20261016_205025.json",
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
    "total_tokens": 58176,
    "prompt_tokens": 49276,
    "cached_prompt_tokens": 12288,
    "completion_tokens": 8900,
    "successful_requests": 36,
    "estimated_cost_usd": 0.011809799999999999
  },
  "evaluations": {
    "grounding": {
      "reported_tickers": [
        "CBRL"
      ],
      "traced_tickers": [
        "CBRL"
      ],
      "ungrounded_tickers": [],
      "used_fallback_parsing": false,
      "ticker_grounding_rate": 1.0,
      "numeric_grounding_rate": 1.0,
      "per_ticker": [
        {
          "ticker": "CBRL",
          "in_trace": true,
          "claimed_numbers": [
            -26.5,
            -2.2,
            -0.0,
            0.46,
            0.58,
            1.0,
            1.56,
            2.0,
            2.4,
            3.0,
            3.05,
            3.22,
            4.0,
            5.0,
            6.7,
            31.35,
            31.8,
            49.26,
            50.71,
            68.97,
            85.1,
            216.66,
            36535000.0,
            43626876.0,
            1036057024.0,
            1541647104.0
          ],
          "unverified_numbers": []
        }
      ]
    },
    "thesis": {
      "per_ticker": [
        {
          "ticker": "CBRL",
          "applicable": true,
          "call": "SELL",
          "fundamental_score": -1.0,
          "signals": [
            [
              "Revenue Growth",
              "-2.2%",
              -1.0
            ],
            [
              "Earnings Growth",
              "85.1%",
              1.0
            ],
            [
              "Upside Potential",
              "-26.5%",
              -1.5
            ],
            [
              "Net Margin",
              "1.0%",
              1.0
            ],
            [
              "Operating Margin",
              "2.4%",
              0.75
            ],
            [
              "Current Ratio",
              0.58,
              -0.5
            ],
            [
              "Debt/Equity",
              216.66,
              -0.75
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
          "ticker": "CBRL",
          "tool_call_count": 1,
          "completed": true,
          "severity": "ok",
          "violations": []
        },
        {
          "agent": "Market Intelligence Analyst",
          "ticker": "CBRL",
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
      "timestamp": "2026-10-17T03:50:27.665502+00:00",
      "canary_ticker": "AAPL",
      "sources": {
        "yfinance_fundamentals": {
          "status": "ok",
          "detail": "real fundamentals returned"
        },
        "yfinance_news": {
          "status": "fail",
          "detail": "0 articles for a canary ticker that should always have news"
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
          "primary_detail": "0 articles for a canary ticker that should always have news",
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
