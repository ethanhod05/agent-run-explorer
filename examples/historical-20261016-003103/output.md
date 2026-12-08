# Workflow run

## Status
completed

## Execution ID
20261016_003103

## Summary
```json
{
  "execution": {
    "execution_id": "20261016_003103",
    "analysis_date": "2026-10-16 00:31:18",
    "input_file": null,
    "tickers": [
      "IONQ"
    ],
    "output_files": [
      "output/alpha_investment_report_20261016_003103.md"
    ],
    "agent_count": 4,
    "task_count": 3,
    "model": "gpt-4o-mini",
    "prompt_version": "v2",
    "elapsed_seconds": 14.1,
    "tool_calls_made": 2,
    "trace_file": "output/traces/trace_20261016_003103.json",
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
    "total_tokens": 10140,
    "prompt_tokens": 7470,
    "cached_prompt_tokens": 0,
    "completion_tokens": 2670,
    "successful_requests": 10,
    "estimated_cost_usd": 0.0027225
  },
  "evaluations": {
    "grounding": {
      "reported_tickers": [
        "IONQ"
      ],
      "traced_tickers": [
        "IONQ"
      ],
      "ungrounded_tickers": [],
      "used_fallback_parsing": false,
      "ticker_grounding_rate": 1.0,
      "numeric_grounding_rate": 1.0,
      "per_ticker": [
        {
          "ticker": "IONQ",
          "in_trace": true,
          "claimed_numbers": [
            -87774752.0,
            -408.2,
            -60.5,
            -25.55,
            -14.5,
            0.0,
            0.42,
            0.53,
            1.0,
            1.63,
            2.0,
            3.0,
            3.93,
            4.0,
            5.0,
            10.66,
            30.9,
            34.35,
            56.46,
            64.06,
            86.5,
            100.0,
            286.8,
            2027.0,
            54498000.0,
            2118968960.0,
            13916408832.0
          ],
          "unverified_numbers": []
        }
      ]
    },
    "thesis": {
      "per_ticker": [
        {
          "ticker": "IONQ",
          "applicable": true,
          "call": "BUY",
          "fundamental_score": 0.5,
          "signals": [
            [
              "Revenue Growth",
              "286.8%",
              1.0
            ],
            [
              "Earnings Growth",
              "0.0%",
              -1.0
            ],
            [
              "Upside Potential",
              "86.5%",
              1.5
            ],
            [
              "Net Margin",
              "0.0%",
              -1.0
            ],
            [
              "Operating Margin",
              "-408.2%",
              -0.75
            ],
            [
              "Current Ratio",
              10.66,
              0.5
            ],
            [
              "Debt/Equity",
              1.63,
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
          "ticker": "IONQ",
          "tool_call_count": 1,
          "completed": true,
          "severity": "ok",
          "violations": []
        },
        {
          "agent": "Market Intelligence Analyst",
          "ticker": "IONQ",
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
      "timestamp": "2026-10-16T04:31:04.839538+00:00",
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
