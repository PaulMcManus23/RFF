using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Rff.Mcp;

// rff-mcp: a local MCP server (stdio) that lets Claude Desktop or Claude Code work with the league.
//   RFF_API_URL      the site, e.g. https://<name>.azurestaticapps.net (or http://localhost:4280)
//   RFF_AGENT_TOKEN  an API token from `rff agent-token`
var url = Environment.GetEnvironmentVariable("RFF_API_URL");
var token = Environment.GetEnvironmentVariable("RFF_AGENT_TOKEN");
if (string.IsNullOrWhiteSpace(url) || string.IsNullOrWhiteSpace(token))
{
    await Console.Error.WriteLineAsync("Set RFF_API_URL (the RFF site) and RFF_AGENT_TOKEN (from `rff agent-token`).");
    return 2;
}

var builder = Host.CreateApplicationBuilder(args);

// stdout carries the MCP protocol, so logs go to stderr.
builder.Logging.AddConsole(o => o.LogToStandardErrorThreshold = LogLevel.Trace);
builder.Services.AddSingleton(_ =>
{
    // One client for the server's lifetime. The long timeout covers the database waking from auto-pause.
    var http = new HttpClient { BaseAddress = new Uri(url.TrimEnd('/') + "/"), Timeout = TimeSpan.FromSeconds(100) };
    http.DefaultRequestHeaders.Add(RffApi.TokenHeader, token);
    return new RffApi(http);
});
builder.Services.AddMcpServer().WithStdioServerTransport().WithTools<RffTools>();

await builder.Build().RunAsync();
return 0;
