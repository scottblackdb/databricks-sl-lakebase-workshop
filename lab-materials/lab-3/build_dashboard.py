"""Builds exemptions_dashboard.lvdash.json (AI/BI dashboard for Lab 3).

Run: python3 lab-materials/lab-3/build_dashboard.py
Students import the generated .lvdash.json in the workspace UI (Dashboards → Create → Import).
Queries are fully qualified (main.default.*) because UI import has no default catalog/schema.
"""
import json
from pathlib import Path

SRC = 'main.default.exemption_requests'

ds_requests = {
    'name': 'ds_requests',
    'displayName': 'Exemption requests',
    'queryLines': [
        'SELECT case_id, case_set, category_label, county, applicant_age, effective_month,\n',
        '       submitted_at, DATE_TRUNC(\'WEEK\', submitted_at) AS submitted_week, status, caseworker,\n',
        '       decided_at, turnaround_hours, turnaround_hours / 24.0 AS turnaround_days,\n',
        '       COALESCE(decision, \'pending\') AS decision, reason_code, ai_recommendation, ai_confidence,\n',
        '       CASE WHEN ai_confidence IS NULL THEN \'4 Not analyzed\'\n',
        '            WHEN ai_confidence < 0.75 THEN \'1 Low (<0.75)\'\n',
        '            WHEN ai_confidence < 0.9 THEN \'2 Medium (0.75-0.9)\'\n',
        '            ELSE \'3 High (>=0.9)\' END AS confidence_band,\n',
        '       CASE WHEN overrode_ai THEN 1 ELSE 0 END AS override_flag,\n',
        '       CASE WHEN decision IS NOT NULL THEN 1 ELSE 0 END AS decided_flag,\n',
        '       CASE WHEN decision = \'approve\' THEN 1 ELSE 0 END AS approved_flag,\n',
        '       CASE WHEN status <> \'decided\' THEN 1 ELSE 0 END AS open_flag,\n',
        '       exemption_start, exemption_end, document_count, documents_analyzed, analysis_seconds\n',
        f'FROM {SRC}\n',
        'WHERE case_set IN (\'production\', \'history\')\n',
    ],
    'columns': [
        {'displayName': 'Requests', 'description': 'Number of exemption requests', 'expression': 'COUNT(`case_id`)'},
        {'displayName': 'Open Requests', 'description': 'Requests not yet decided', 'expression': 'SUM(`open_flag`)'},
        {'displayName': 'Approval Rate', 'description': 'Approved / decided', 'expression': 'SUM(`approved_flag`) * 1.0 / NULLIF(SUM(`decided_flag`), 0)'},
        {'displayName': 'Override Rate', 'description': 'Decisions that differed from the AI recommendation / decided', 'expression': 'SUM(`override_flag`) * 1.0 / NULLIF(SUM(`decided_flag`), 0)'},
        {'displayName': 'Avg Turnaround Days', 'description': 'Average days from submission to decision', 'expression': 'AVG(`turnaround_days`)'},
    ],
}


def text(name, lines, x, y, w, h):
    return {'widget': {'name': name, 'multilineTextboxSpec': {'lines': lines}}, 'position': {'x': x, 'y': y, 'width': w, 'height': h}}


def measure_field(m):
    return {'name': f'measure({m})', 'expression': f'MEASURE(`{m}`)'}


def counter(name, m, title, x, y, fmt=None):
    enc = {'fieldName': f'measure({m})', 'displayName': title}
    if fmt:
        enc['format'] = fmt
    return {
        'widget': {
            'name': name,
            'queries': [{'name': 'main_query', 'query': {'datasetName': 'ds_requests', 'fields': [measure_field(m)], 'disaggregated': False}}],
            'spec': {'version': 2, 'widgetType': 'counter', 'encodings': {'value': enc}, 'frame': {'title': title, 'showTitle': True}},
        },
        'position': {'x': x, 'y': y, 'width': 3, 'height': 3},
    }


PCT = {'type': 'number-percent', 'decimalPlaces': {'type': 'max', 'places': 1}}
DAYS = {'type': 'number-plain', 'decimalPlaces': {'type': 'max', 'places': 1}}

DECISION_COLORS = [
    {'value': 'approve', 'color': '#3C9D8F'},
    {'value': 'deny', 'color': '#E0654F'},
    {'value': 'request_info', 'color': '#F2B441'},
    {'value': 'pending', 'color': '#9AA5B1'},
]


def bar(name, title, fields, x_enc, y_enc, color_enc, pos, horizontal=False):
    enc = {'x': x_enc, 'y': y_enc}
    if color_enc:
        enc['color'] = color_enc
    return {
        'widget': {
            'name': name,
            'queries': [{'name': 'main_query', 'query': {'datasetName': 'ds_requests', 'fields': fields, 'disaggregated': False}}],
            'spec': {'version': 3, 'widgetType': 'bar', 'encodings': enc, 'frame': {'title': title, 'showTitle': True}},
        },
        'position': pos,
    }


def multi_filter(name, field, title, x, y, w):
    qn = f'ds_requests_{field}'
    return {
        'widget': {
            'name': name,
            'queries': [{'name': qn, 'query': {'datasetName': 'ds_requests', 'fields': [{'name': field, 'expression': f'`{field}`'}], 'disaggregated': False}}],
            'spec': {'version': 2, 'widgetType': 'filter-multi-select', 'encodings': {'fields': [{'fieldName': field, 'displayName': title, 'queryName': qn}]}, 'frame': {'title': title, 'showTitle': True}},
        },
        'position': {'x': x, 'y': y, 'width': w, 'height': 1},
    }


layout = [
    text('header', [
        '# Community Engagement Exemptions — Caseworker Operations\n',
        '\n',
        'Requests for exemption from the H.R. 1 §71119 community engagement requirement (80 hours/month, effective January 2027). '
        'Data streams from the caseworker app\'s Lakebase database into Delta via **Lakehouse Sync**. '
        '**Watch the override rate:** caseworkers overrule the AI recommendation far more often when extraction confidence is low. '
        '*Synthetic training data.*\n',
    ], 0, 0, 12, 2),
    multi_filter('filter_category', 'category_label', 'Exemption category', 0, 2, 4),
    multi_filter('filter_county', 'county', 'County', 4, 2, 4),
    multi_filter('filter_caseworker', 'caseworker', 'Caseworker', 8, 2, 4),
    counter('kpi_requests', 'Requests', 'Requests', 0, 3),
    counter('kpi_open', 'Open Requests', 'Open requests', 3, 3),
    counter('kpi_approval', 'Approval Rate', 'Approval rate', 6, 3, PCT),
    counter('kpi_override', 'Override Rate', 'AI override rate', 9, 3, PCT),
    bar('weekly_volume', 'Requests by week and decision',
        [{'name': 'weekly(submitted_week)', 'expression': 'DATE_TRUNC("WEEK", `submitted_week`)'}, measure_field('Requests'), {'name': 'decision', 'expression': '`decision`'}],
        {'fieldName': 'weekly(submitted_week)', 'scale': {'type': 'temporal'}, 'displayName': 'Week submitted'},
        {'fieldName': 'measure(Requests)', 'scale': {'type': 'quantitative'}, 'displayName': 'Requests'},
        {'fieldName': 'decision', 'scale': {'type': 'categorical', 'mappings': DECISION_COLORS}, 'displayName': 'Decision'},
        {'x': 0, 'y': 6, 'width': 6, 'height': 6}),
    bar('by_category', 'Requests by exemption category',
        [{'name': 'category_label', 'expression': '`category_label`'}, measure_field('Requests'), {'name': 'decision', 'expression': '`decision`'}],
        {'fieldName': 'measure(Requests)', 'scale': {'type': 'quantitative'}, 'displayName': 'Requests'},
        {'fieldName': 'category_label', 'scale': {'type': 'categorical', 'sort': {'by': 'value'}}, 'displayName': 'Category'},
        {'fieldName': 'decision', 'scale': {'type': 'categorical', 'mappings': DECISION_COLORS}, 'displayName': 'Decision'},
        {'x': 6, 'y': 6, 'width': 6, 'height': 6}),
    bar('override_by_confidence', 'AI override rate by extraction confidence',
        [{'name': 'confidence_band', 'expression': '`confidence_band`'}, measure_field('Override Rate')],
        {'fieldName': 'confidence_band', 'scale': {'type': 'categorical', 'sort': {'by': 'alphabetical'}}, 'displayName': 'AI confidence band'},
        {'fieldName': 'measure(Override Rate)', 'scale': {'type': 'quantitative'}, 'displayName': 'Override rate', 'format': PCT},
        None, {'x': 0, 'y': 12, 'width': 6, 'height': 6}),
    bar('turnaround_by_caseworker', 'Average turnaround (days) by caseworker',
        [{'name': 'caseworker', 'expression': '`caseworker`'}, measure_field('Avg Turnaround Days')],
        {'fieldName': 'measure(Avg Turnaround Days)', 'scale': {'type': 'quantitative'}, 'displayName': 'Avg days', 'format': DAYS},
        {'fieldName': 'caseworker', 'scale': {'type': 'categorical', 'sort': {'by': 'value'}}, 'displayName': 'Caseworker'},
        None, {'x': 6, 'y': 12, 'width': 6, 'height': 6}),
    text('open_header', ['## Open requests\n', 'Live work queue from the shared production branch (as of the last Lakehouse Sync).\n'], 0, 18, 12, 1),
    {
        'widget': {
            'name': 'open_table',
            'queries': [{'name': 'main_query', 'query': {'datasetName': 'ds_open', 'fields': [{'name': c, 'expression': f'`{c}`'} for c in ['case_id', 'category_label', 'county', 'submitted_at', 'status', 'caseworker', 'documents_analyzed', 'document_count']], 'disaggregated': True}}],
            'spec': {
                'version': 2, 'widgetType': 'table',
                'encodings': {'columns': [
                    {'fieldName': 'case_id', 'displayName': 'Case'},
                    {'fieldName': 'category_label', 'displayName': 'Category'},
                    {'fieldName': 'county', 'displayName': 'County'},
                    {'fieldName': 'submitted_at', 'displayName': 'Submitted'},
                    {'fieldName': 'status', 'displayName': 'Status'},
                    {'fieldName': 'caseworker', 'displayName': 'Caseworker'},
                    {'fieldName': 'documents_analyzed', 'displayName': 'Docs analyzed'},
                    {'fieldName': 'document_count', 'displayName': 'Docs'},
                ]},
                'frame': {'title': 'Open requests', 'showTitle': True},
            },
        },
        'position': {'x': 0, 'y': 19, 'width': 12, 'height': 6},
    },
]

ds_open = {
    'name': 'ds_open',
    'displayName': 'Open requests',
    'queryLines': [
        'SELECT case_id, category_label, county, submitted_at, status, caseworker, documents_analyzed, document_count\n',
        f'FROM {SRC}\n',
        "WHERE case_set = 'production' AND status <> 'decided'\n",
        'ORDER BY submitted_at\n',
    ],
}

dashboard = {
    'datasets': [ds_requests, ds_open],
    'pages': [{'name': 'overview', 'displayName': 'Overview', 'pageType': 'PAGE_TYPE_CANVAS', 'layoutVersion': 'GRID_V1', 'layout': layout}],
    'uiSettings': {
        'theme': {
            'canvasBackgroundColor': {'light': '#F7F8FA', 'dark': '#1F272D'},
            'widgetBackgroundColor': {'light': '#FFFFFF', 'dark': '#11171C'},
            'widgetBorderColor': {'light': '#FFFFFF', 'dark': '#11171C'},
            'fontColor': {'light': '#1B2733', 'dark': '#E8ECF0'},
            'selectionColor': {'light': '#2272B4', 'dark': '#8ACAFF'},
            'visualizationColors': ['#1D5C8C', '#3C9D8F', '#F2B441', '#E0654F', '#7A5195', '#5DA9E9', '#9AA5B1'],
            'widgetHeaderAlignment': 'LEFT',
        }
    },
}

out = Path(__file__).with_name('exemptions_dashboard.lvdash.json')
out.write_text(json.dumps(dashboard, indent=2) + '\n')
print(f'wrote {out}')
